
from fastapi import APIRouter, Depends, Query, Path
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_event import ParkingEvent
from app.schemas.history import ParkingEventResponse


# ==========================================
# 1. CONFIGURATION
# ==========================================

EXPECTED_PLACES = 4

VALID_PLACE_CODES = {
    f"P{i}" for i in range(1, EXPECTED_PLACES + 1)
}


# ==========================================
# 2. ROUTER
# ==========================================

router = APIRouter(
    prefix="/api/v1/parking/history",
    tags=["History"]
)


# ==========================================
# 3. HISTORIQUE GENERAL
# ==========================================

@router.get(
    "/",
    response_model=list[ParkingEventResponse]
)
def get_parking_history(
    limit: int = Query(
        default=50,
        ge=1,
        le=500
    ),
    db: Session = Depends(get_db)
):

    """Return the latest parking events."""

    return (
        db.query(ParkingEvent)
        .order_by(
            ParkingEvent.occurred_at.desc(),
            ParkingEvent.id.desc()
        )
        .limit(limit)
        .all()
    )


# ==========================================
# 4. HISTORIQUE D'UNE PLACE
# ==========================================

@router.get(
    "/{place_code}",
    response_model=list[ParkingEventResponse]
)
def get_place_history(
    place_code: str = Path(
        ...,
        pattern=r"^[Pp][1-4]$"
    ),
    limit: int = Query(
        default=50,
        ge=1,
        le=500
    ),
    db: Session = Depends(get_db)
):

    """Return events for a specific parking place."""

    normalized_code = place_code.upper()

    return (
        db.query(ParkingEvent)
        .filter(
            ParkingEvent.place_code == normalized_code
        )
        .order_by(
            ParkingEvent.occurred_at.desc(),
            ParkingEvent.id.desc()
        )
        .limit(limit)
        .all()
    )
