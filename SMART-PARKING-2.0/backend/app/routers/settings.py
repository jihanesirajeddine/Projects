from decimal import Decimal
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from sqlalchemy import text
from sqlalchemy.orm import Session
from app.database import get_db
from app.security import admin, require_user
from app.config import settings
from app.services.barrier_service import get_barrier_status
from app.services.mqtt_service import commands_enabled

router = APIRouter(prefix="/api/v1/settings",tags=["Settings"])


class Site(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True,extra="forbid")
    name: str = Field(min_length=1,max_length=60)
    address: str = Field(max_length=180)
    hourly_rate: Decimal = Field(gt=0,max_digits=7,decimal_places=2)
    grace_minutes: int = Field(ge=0,le=60)
    max_booking_hours: int = Field(ge=0,le=8760)
    payment_minutes: int = Field(ge=0,le=1440)
    sensor_seconds: int = Field(ge=5,le=300)
    version: int = Field(ge=1)


@router.get("/")
def read_site(user=Depends(require_user),db:Session=Depends(get_db)):
    row=dict(db.execute(text("SELECT * FROM site_settings WHERE id=1")).mappings().one())
    row.pop("id")
    state=get_barrier_status()
    return {"site":row,"infrastructure":{
        "database":"connected","mqtt":state["mqtt_connected"],"esp32":state["device_online"],
        "tls":settings.MQTT_TLS, "commands":commands_enabled() and user["role"]=="admin",
        "spaces":4,"sensors":6}}


@router.put("/")
def save_site(body:Site,user=Depends(admin),db:Session=Depends(get_db)):
    updated=db.scalar(text("""
        UPDATE site_settings SET name=:name,address=:address,hourly_rate=:hourly_rate,
        grace_minutes=:grace_minutes,max_booking_hours=:max_booking_hours,
        sensor_seconds=:sensor_seconds,payment_minutes=:payment_minutes,version=version+1
        WHERE id=1 AND version=:version RETURNING version
    """),body.model_dump())
    if not updated:
        raise HTTPException(409,"Settings changed. Reload before saving.")
    db.commit()
    return read_site(user,db)
