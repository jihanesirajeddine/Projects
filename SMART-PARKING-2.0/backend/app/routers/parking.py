
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_place import ParkingPlace
from app.schemas.parking import (
    ParkingPlaceResponse,
    ParkingStatusResponse,
)
from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
)

router = APIRouter(
    prefix="/api/v1/parking",
    tags=["Parking"]
)


@router.get("/places", response_model=list[ParkingPlaceResponse])
def get_parking_places(db: Session = Depends(get_db)):
    """Return all parking places."""

    places = (
        db.query(ParkingPlace)
        .order_by(ParkingPlace.place_code.asc())
        .all()
    )

    return places


@router.get("/status", response_model=ParkingStatusResponse)
def get_parking_status(db: Session = Depends(get_db)):
    """Return the current global parking status."""

    places = db.query(ParkingPlace).all()

    total = len(places)
    occupied = sum(1 for place in places if place.status == "occupied")
    free = sum(1 for place in places if place.status == "free")

    return ParkingStatusResponse(
        total_places=total,
        free_places=free,
        occupied_places=occupied,
        places=places
    )


@router.get("/places/{place_code}", response_model=ParkingPlaceResponse)
def get_parking_place(
    place_code: str,
    db: Session = Depends(get_db)
):
    """Return details of one parking place."""

    place = (
        db.query(ParkingPlace)
        .filter(ParkingPlace.place_code == place_code.upper())
        .first()
    )

    if place is None:
        raise HTTPException(
            status_code=404,
            detail=f"Parking place {place_code} not found"
        )

    return place
