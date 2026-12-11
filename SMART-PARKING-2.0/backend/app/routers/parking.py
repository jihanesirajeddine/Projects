
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_place import ParkingPlace
from app.schemas.parking import (
    ParkingPlaceResponse,
    ParkingStatusResponse,
)


# ==========================================
# 1. CONFIGURATION DU PARKING
# ==========================================

EXPECTED_PLACE_CODES = ("P1", "P2", "P3", "P4")


# ==========================================
# 2. ROUTER
# ==========================================

router = APIRouter(
    prefix="/api/v1/parking",
    tags=["Parking"]
)


# ==========================================
# 3. RECUPERER LES QUATRE PLACES
# ==========================================

@router.get(
    "/places",
    response_model=list[ParkingPlaceResponse]
)
def get_parking_places(db: Session = Depends(get_db)):

    """Return the four configured parking places."""

    places = (
        db.query(ParkingPlace)
        .filter(
            ParkingPlace.place_code.in_(EXPECTED_PLACE_CODES)
        )
        .order_by(ParkingPlace.place_code.asc())
        .all()
    )

    return places


# ==========================================
# 4. STATUT GLOBAL DU PARKING
# ==========================================

@router.get(
    "/status",
    response_model=ParkingStatusResponse
)
def get_parking_status(db: Session = Depends(get_db)):

    """Return the current status of the four parking places."""

    places = (
        db.query(ParkingPlace)
        .filter(
            ParkingPlace.place_code.in_(EXPECTED_PLACE_CODES)
        )
        .order_by(ParkingPlace.place_code.asc())
        .all()
    )

    total = len(places)

    occupied = sum(
        1 for place in places
        if place.status == "occupied"
    )

    free = sum(
        1 for place in places
        if place.status == "free"
    )

    return ParkingStatusResponse(
        total_places=total,
        free_places=free,
        occupied_places=occupied,
        places=places
    )


# ==========================================
# 5. RECUPERER UNE PLACE PARTICULIERE
# ==========================================

@router.get(
    "/places/{place_code}",
    response_model=ParkingPlaceResponse
)
def get_parking_place(
    place_code: str,
    db: Session = Depends(get_db)
):

    """Return details of one configured parking place."""

    place_code = place_code.strip().upper()

    if place_code not in EXPECTED_PLACE_CODES:

        raise HTTPException(
            status_code=404,
            detail="Invalid parking place. Available places: P1, P2, P3, P4"
        )

    place = (
        db.query(ParkingPlace)
        .filter(
            ParkingPlace.place_code == place_code
        )
        .first()
    )

    if place is None:

        raise HTTPException(
            status_code=404,
            detail=f"Parking place {place_code} not found"
        )

    return place
