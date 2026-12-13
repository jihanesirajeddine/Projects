"""Browser access for one local FastAPI process. A restart invalidates issued JWTs."""
import hashlib
import secrets
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from threading import Lock
from typing import Literal
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.config import settings
from app.database import get_db

router = APIRouter(prefix="/api/v1/auth", tags=["Accounts"])
KEY = secrets.token_bytes(48)
COOKIE = "sp_session"
TTL = 8 * 3600
Role = Literal["admin", "operator", "viewer"]
attempts = defaultdict(deque)
guard = Lock()


def password_hash(value: str, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", value.encode(), bytes.fromhex(salt), 600000)
    return salt + "." + digest.hex()


def matches(value, stored):
    return secrets.compare_digest(stored, password_hash(value, stored.split(".")[0]))


class Login(BaseModel):
    username: str = Field(pattern=r"^[a-zA-Z0-9_.-]{3,48}$")
    password: SecretStr = Field(min_length=1, max_length=128)


class NewUser(Login):
    role: Role


class AccountChange(BaseModel):
    role: Role
    active: bool


class ChangePassword(BaseModel):
    current: SecretStr
    new: SecretStr


class Preferences(BaseModel):
    compact: bool
    badge: bool


def check_password(value):
    if not 12 <= len(value) <= 128 or not value.strip():
        raise HTTPException(422, "Use a password of 12 to 128 characters.")


def require_user(request: Request, db: Session = Depends(get_db)):
    try:
        token = jwt.decode(request.cookies.get(COOKIE, ""), KEY, algorithms=["HS256"],
                           options={"require": ["sub", "exp", "jti"]})
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Sign in required.")
    user = db.execute(text("""
        SELECT u.id, u.username, u.role, u.compact, u.badge
        FROM web_users u JOIN web_sessions s ON u.id=s.user_id
        WHERE s.token_id=:key AND u.active AND s.expires>now() AND u.id=:uid
    """), dict(key=token["jti"], uid=int(token["sub"]))).mappings().first()
    if not user:
        raise HTTPException(401, "Session expired.")
    request.state.session = token["jti"]
    return dict(user)


def admin(user=Depends(require_user)):
    if user["role"] != "admin":
        raise HTTPException(403, "Administrator access required.")
    return user


def staff(user=Depends(require_user)):
    if user["role"] == "viewer":
        raise HTTPException(403, "Operator access required.")
    return user


@router.post("/login")
def login(body: Login, request: Request, response: Response, db: Session = Depends(get_db)):
    ip = request.client.host if request.client else "local"
    now = time.monotonic()
    with guard:
        recent = attempts[ip]
        while recent and recent[0] <= now - 60:
            recent.popleft()
        if len(recent) >= 10:
            raise HTTPException(429, "Too many attempts. Wait one minute.")
        recent.append(now)
    row = db.execute(text("SELECT * FROM web_users WHERE username=:name FOR UPDATE"),
                     {"name":body.username.lower()}).mappings().first()
    valid = matches(body.password.get_secret_value(), row.password_hash if row else "0"*32+"."+"0"*64)
    if not valid or not row or not row.active:
        raise HTTPException(401, "Invalid account or password.")
    with guard:
        attempts.pop(ip, None)
    key = str(uuid.uuid4())
    expires = datetime.now(timezone.utc) + timedelta(seconds=TTL)
    db.execute(text("DELETE FROM web_sessions WHERE expires <= now()"))
    db.execute(text("INSERT INTO web_sessions VALUES (:k,:u,:e)"),dict(k=key,u=row.id,e=expires))
    db.commit()
    token = jwt.encode(dict(sub=str(row.id), jti=key, exp=expires), KEY, algorithm="HS256")
    response.set_cookie(COOKIE, token, max_age=TTL, httponly=True, secure=settings.COOKIE_SECURE,
                        samesite="strict", path="/")
    return {field:row[field] for field in ("id","username","role","compact","badge")}


@router.get("/me")
def me(user=Depends(require_user)):
    return user


@router.post("/logout")
def logout(request: Request, response: Response, user=Depends(require_user), db: Session = Depends(get_db)):
    db.execute(text("DELETE FROM web_sessions WHERE token_id=:k"), {"k":request.state.session})
    db.commit()
    response.delete_cookie(COOKIE, path="/", secure=settings.COOKIE_SECURE, httponly=True, samesite="strict")
    return {"ok":True}


@router.put("/preferences")
def preferences(body: Preferences, user=Depends(require_user), db: Session = Depends(get_db)):
    db.execute(text("UPDATE web_users SET compact=:compact,badge=:badge WHERE id=:id"),
               dict(id=user["id"], **body.model_dump()))
    db.commit()
    return dict(user, **body.model_dump())


@router.post("/password")
def change_password(body: ChangePassword, response: Response, user=Depends(require_user), db: Session = Depends(get_db)):
    args={"id":user["id"]}
    stored=db.scalar(text("SELECT password_hash FROM web_users WHERE id=:id FOR UPDATE"),args)
    check_password(body.new.get_secret_value())
    if not matches(body.current.get_secret_value(), stored):
        raise HTTPException(400, "Current password is incorrect.")
    db.execute(text("UPDATE web_users SET password_hash=:h WHERE id=:id"),
               dict(**args,h=password_hash(body.new.get_secret_value())))
    db.execute(text("DELETE FROM web_sessions WHERE user_id=:id"),args)
    db.commit()
    response.delete_cookie(COOKIE, path="/")
    return {"ok":True}


@router.get("/users")
def users(user=Depends(admin), db: Session = Depends(get_db)):
    return [dict(r) for r in db.execute(text(
        "SELECT id,username,role,active FROM web_users ORDER BY username")).mappings()]


@router.post("/users", status_code=201)
def add_user(body: NewUser, user=Depends(admin), db: Session = Depends(get_db)):
    check_password(body.password.get_secret_value())
    uid=db.scalar(text("""
        INSERT INTO web_users(username,password_hash,role) VALUES (:u,:h,:r)
        ON CONFLICT DO NOTHING RETURNING id
    """),dict(u=body.username.lower(),h=password_hash(body.password.get_secret_value()),r=body.role))
    if not uid:
        raise HTTPException(409,"Username already in use.")
    db.commit()
    return {"id":uid}


@router.patch("/users/{uid}")
def update_user(uid:int, body:AccountChange, user=Depends(admin), db:Session=Depends(get_db)):
    if uid==user["id"]:
        raise HTTPException(409,"You cannot change your own access.")
    db.execute(text("SELECT pg_advisory_xact_lock(806001)"))
    if not db.scalar(text("SELECT active AND role='admin' FROM web_users WHERE id=:id"),{"id":user["id"]}):
        raise HTTPException(403,"Admin session changed.")
    found=db.scalar(text("UPDATE web_users SET role=:role,active=:active WHERE id=:id RETURNING id"),
                    dict(id=uid,**body.model_dump()))
    if not found:
        raise HTTPException(404,"User not found.")
    db.execute(text("DELETE FROM web_sessions WHERE user_id=:id"),{"id":uid})
    db.commit()
    return {"ok":True}
