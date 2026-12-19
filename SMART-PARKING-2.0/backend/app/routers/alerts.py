from datetime import datetime, timezone
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.security import require_user
from app.services import alert_service

router=APIRouter(prefix="/api/v1/alerts",tags=["Alerts"])
SOURCE=""" FROM parking_alerts a LEFT JOIN alert_reads r
    ON r.alert_id=a.id AND r.user_id=:uid WHERE (a.kind <> 'payment' OR :staff) """


def args(user):
    return {"uid":user["id"],"staff":user["role"]!="viewer"}


@router.get("/summary")
def summary(user=Depends(require_user),db:Session=Depends(get_db)):
    counts=db.execute(text("""
        SELECT count(*) FILTER(WHERE r.read_at IS NULL AND a.resolved_at IS NULL) AS unread,
               count(*) FILTER(WHERE resolved_at IS NULL) AS active,
               count(*) FILTER(WHERE resolved_at IS NULL AND severity='critical') AS critical,
               count(*) FILTER(WHERE resolved_at IS NOT NULL) AS resolved,
               coalesce(max(a.id),0) AS latest_id
    """+SOURCE),args(user)).mappings().one()
    stamp=alert_service.last_scan
    return dict(counts,last_scan=stamp,monitoring=bool(stamp and (datetime.now(timezone.utc)-stamp).total_seconds()<20))


@router.get("/")
def alerts(view:Literal["all","active","critical","resolved","unread"]="all",
           page:int=Query(1,ge=1,le=10000000),size:int=Query(20,ge=1,le=100),
           user=Depends(require_user),db:Session=Depends(get_db)):
    where=SOURCE+" AND "+{"all":"true","active":"resolved_at IS NULL",
        "critical":"resolved_at IS NULL AND severity='critical'",
        "resolved":"resolved_at IS NOT NULL","unread":"r.read_at IS NULL AND a.resolved_at IS NULL"}[view]
    total=db.scalar(text("SELECT count(*)"+where),args(user))
    rows=db.execute(text("""SELECT a.id,kind,severity,source,title,description,created_at,
        r.read_at,resolved_at """+where+"""
        ORDER BY (resolved_at IS NULL) DESC,a.id DESC LIMIT :size OFFSET :offset"""),
        dict(**args(user),size=size,offset=(page-1)*size)).mappings()
    return {"total":total,"items":[dict(row) for row in rows]}


@router.patch("/read-all")
def mark_all(through_id:int=Query(ge=0,le=9223372036854775807),
             user=Depends(require_user),db:Session=Depends(get_db)):
    result=db.execute(text("INSERT INTO alert_reads(user_id,alert_id) SELECT :uid,a.id"+SOURCE+
        " AND r.read_at IS NULL AND a.resolved_at IS NULL AND a.id<=:last ON CONFLICT DO NOTHING"),
        dict(**args(user),last=through_id))
    db.commit()
    return {"updated":result.rowcount}


@router.patch("/{alert_id}/read")
def mark_read(alert_id:int,user=Depends(require_user),db:Session=Depends(get_db)):
    stamp=db.scalar(text("""INSERT INTO alert_reads(user_id,alert_id)
        SELECT :uid,a.id FROM parking_alerts a WHERE a.id=:aid AND (a.kind<>'payment' OR :staff)
        ON CONFLICT (user_id,alert_id) DO UPDATE SET read_at=alert_reads.read_at RETURNING read_at"""),
        dict(**args(user),aid=alert_id))
    if not stamp:
        raise HTTPException(404,"Alert not found.")
    db.commit()
    return {"id":alert_id,"read_at":stamp}
