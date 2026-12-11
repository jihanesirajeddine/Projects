
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_place import ParkingPlace
from app.schemas.statistics import ParkingStatisticsResponse


# ==========================================
# 1. CONFIGURATION DU PARKING
# ==========================================

EXPECTED_PLACES = 4

VALID_PLACE_CODES = [
    f"P{i}" for i in range(1, EXPECTED_PLACES + 1)
]


# ==========================================
# 2. ROUTER
# ==========================================

router = APIRouter(
    prefix="/api/v1/statistics",
    tags=["Statistics"]
)


# ==========================================
# 3. STATISTIQUES DU PARKING
# ==========================================

@router.get(
    "/",
    response_model=ParkingStatisticsResponse
)
def get_parking_statistics(
    db: Session = Depends(get_db)
):

    """Calculate current parking statistics."""

    # Récupérer uniquement les quatre places configurées
    places = (
        db.query(ParkingPlace)
        .filter(
            ParkingPlace.place_code.in_(VALID_PLACE_CODES)
        )
        .all()
    )

    # Capacité totale configurée
    total = EXPECTED_PLACES

    # Nombre de places occupées
    occupied = sum(
        1 for place in places
        if place.status == "occupied"
    )

    # Nombre de places libres
    free = sum(
        1 for place in places
        if place.status == "free"
    )

    # Dernière mise à jour des quatre places
    last_updated = (
        db.query(
            func.max(ParkingPlace.updated_at)
        )
        .filter(
            ParkingPlace.place_code.in_(VALID_PLACE_CODES)
        )
        .scalar()
    )

    # Calcul du taux d'occupation
    occupancy_rate = round(
        (occupied / total) * 100,
        2
    )

    # Construction de la réponse
    return ParkingStatisticsResponse(

        total_places=total,

        free_places=free,

        occupied_places=occupied,

        occupancy_rate=occupancy_rate,

        last_updated=last_updated
    )
