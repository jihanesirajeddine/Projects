
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_event import ParkingEvent
from app.schemas.history import ParkingEventResponse
from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
)

router = APIRouter(
    prefix="/api/v1/parking/history",
    tags=["History"]
)


@router.get("/", response_model=list[ParkingEventResponse])
def get_parking_history(
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db)
):
    """Return the latest parking events."""

    return (
        db.query(ParkingEvent)
        .order_by(ParkingEvent.occurred_at.desc())
        .limit(limit)
        .all()
    )


@router.get("/{place_code}",
            response_model=list[ParkingEventResponse])
def get_place_history(
    place_code: str,
    limit: int = Query(default=50, ge=1, le=500),
    db: Session = Depends(get_db)
):
    """Return events for a specific parking place."""

    return (
        db.query(ParkingEvent)
        .filter(ParkingEvent.place_code == place_code.upper())
        .order_by(ParkingEvent.occurred_at.desc())
        .limit(limit)
        .all()
    )
