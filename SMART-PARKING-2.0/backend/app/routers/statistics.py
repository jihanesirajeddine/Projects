
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_place import ParkingPlace
from app.schemas.statistics import ParkingStatisticsResponse
from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
)

router = APIRouter(
    prefix="/api/v1/statistics",
    tags=["Statistics"]
)


@router.get("/", response_model=ParkingStatisticsResponse)
def get_parking_statistics(db: Session = Depends(get_db)):
    """Calculate current parking statistics."""

    places = db.query(ParkingPlace).all()

    total = len(places)

    occupied = sum(
        1 for place in places
        if place.status == "occupied"
    )

    free = sum(
        1 for place in places
        if place.status == "free"
    )

    last_updated = db.query(
        func.max(ParkingPlace.updated_at)
    ).scalar()

    occupancy_rate = (
        round((occupied / total) * 100, 2)
        if total > 0 else 0.0
    )

    return ParkingStatisticsResponse(
        total_places=total,
        free_places=free,
        occupied_places=occupied,
        occupancy_rate=occupancy_rate,
        last_updated=last_updated
    )
