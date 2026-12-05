
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.sensor_reading import SensorReading
from app.schemas.sensor import SensorReadingResponse
from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
)

router = APIRouter(
    prefix="/api/v1/sensors",
    tags=["Sensors"]
)


@router.get("/latest", response_model=list[SensorReadingResponse])
def get_latest_sensor_readings(
    limit: int = Query(default=8, ge=1, le=100),
    db: Session = Depends(get_db)
):
    """Return the latest sensor readings."""

    return (
        db.query(SensorReading)
        .order_by(SensorReading.measured_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/{sensor_number}/latest",
            response_model=SensorReadingResponse)
def get_sensor_latest(
    sensor_number: int,
    db: Session = Depends(get_db)
):
    """Return the latest reading of a specific sensor."""

    reading = (
        db.query(SensorReading)
        .filter(SensorReading.sensor_number == sensor_number)
        .order_by(SensorReading.measured_at.desc())
        .first()
    )

    if reading is None:
        from fastapi import HTTPException
        raise HTTPException(
            status_code=404,
            detail="No reading found for this sensor"
        )

    return reading
