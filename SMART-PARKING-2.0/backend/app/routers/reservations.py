import secrets
from sqlalchemy import text
from datetime import timedelta

from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from sqlalchemy.orm import Session

from app.database import get_db

from app.models.reservation import Reservation
from app.models.parking_place import ParkingPlace
from app.models.parking_session import ParkingSession

from app.schemas.reservation import (
    ReservationCreate,
    ReservationResponse,
    ReservationStatus,
    ReservationStatusUpdate,
)


router = APIRouter(
    prefix="/api/v1/reservations",
    tags=["Reservations"]
)


ACTIVE_STATUSES = (
    "PENDING",
    "CONFIRMED",
)


ALLOWED_TRANSITIONS = {
    "PENDING": {"CONFIRMED", "CANCELLED"},
    "CONFIRMED": {"CANCELLED", "COMPLETED", "EXPIRED"},
    "CANCELLED": set(),
    "COMPLETED": set(),
    "EXPIRED": set(),
}


def generate_reference():

    date_part = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d")

    random_part = secrets.token_hex(3).upper()

    return f"RSV-{date_part}-{random_part}"


# ==========================================
# 1. GET ALL RESERVATIONS
# ==========================================

@router.get(
    "/",
    response_model=list[ReservationResponse]
)
def get_reservations(

    status: ReservationStatus | None = Query(
        default=None
    ),

    place_code: str | None = Query(
        default=None,
        pattern="^P[1-4]$"
    ),

    q: str | None = Query(
        default=None,
        max_length=100
    ),

    limit: int = Query(
        default=100,
        ge=1,
        le=500
    ),

    offset: int = Query(
        default=0,
        ge=0
    ),

    db: Session = Depends(get_db),

):

    query = db.query(Reservation)

    if status:
        query = query.filter(
            Reservation.status == status
        )

    if place_code:
        query = query.filter(
            Reservation.place_code == place_code
        )

    if q:
        search = f"%{q.strip()}%"

        query = query.filter(
            Reservation.customer_name.ilike(search)
            | Reservation.vehicle_plate.ilike(search)
            | Reservation.reference.ilike(search)
        )

    rows = (
        query
        .order_by(Reservation.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


    if rows:
        from app.mobile_api import Quote
        choices={x.ref:x for x in db.query(Quote).filter(Quote.ref.in_([r.reference for r in rows]))}
        for r in rows:
            x=choices.get(r.reference)
            if x:
                r.mobile_choice=dict(method=x.method, cents=x.cents, receipt=x.receipt)
    return rows

# ==========================================
# 2. CREATE RESERVATION
# ==========================================

@router.post(
    "/",
    response_model=ReservationResponse,
    status_code=201
)
def create_reservation(

    request: ReservationCreate,

    db: Session = Depends(get_db),

):

    now = datetime.now(timezone.utc)

    limit_hours=db.scalar(text("SELECT max_booking_hours FROM site_settings WHERE id=1"))
    limit_hours=min(limit_hours or 24,24)
    if request.end_at-request.start_at > timedelta(hours=limit_hours):
        raise HTTPException(422, f"Reservation limit: {limit_hours} hours.")
    if request.start_at <= now:

        raise HTTPException(
            status_code=422,
            detail="Reservation must start in the future."
        )

    # Same transaction lock as mobile bookings, including vehicle conflicts.
    db.execute(text('SELECT pg_advisory_xact_lock(9202601)'))
    # Serialize overlapping bookings for this space.
    if not db.query(ParkingPlace).filter_by(place_code=request.place_code).with_for_update().first():
        raise HTTPException(404, "Parking place not found.")

    conflict = (
        db.query(Reservation)
        .filter(
            (Reservation.place_code == request.place_code) | (Reservation.vehicle_plate == " ".join(request.vehicle_plate.split())),

            Reservation.status.in_(ACTIVE_STATUSES),

            Reservation.start_at < request.end_at,

            Reservation.end_at > request.start_at,
        )
        .first()
    )

    if conflict:

        raise HTTPException(
            status_code=409,
            detail="This parking place or vehicle is already booked "
                   "during the selected period."
        )

    reservation = Reservation(

        reference=generate_reference(),

        customer_name=request.customer_name,

        customer_phone=request.customer_phone,

        vehicle_plate=" ".join(request.vehicle_plate.split()),

        place_code=request.place_code,

        start_at=request.start_at,

        end_at=request.end_at,

        status="PENDING",

        notes=request.notes,
    )

    db.add(reservation)

    db.commit()

    db.refresh(reservation)

    return reservation


# ==========================================
# 3. GET RESERVATION DETAILS
# ==========================================

@router.get(
    "/{reservation_id}",
    response_model=ReservationResponse
)
def get_reservation(

    reservation_id: int,

    db: Session = Depends(get_db),

):

    reservation = (
        db.query(Reservation)
        .filter(
            Reservation.id == reservation_id
        )
        .first()
    )

    if reservation is None:

        raise HTTPException(
            status_code=404,
            detail="Reservation not found."
        )

    return reservation


# ==========================================
# 4. UPDATE RESERVATION STATUS
# ==========================================

@router.patch(
    "/{reservation_id}/status",
    response_model=ReservationResponse
)
def update_reservation_status(

    reservation_id: int,

    request: ReservationStatusUpdate,

    db: Session = Depends(get_db),

):

    reservation = (
        db.query(Reservation)
        .filter(
            Reservation.id == reservation_id
        )
        .with_for_update()
        .first()
    )

    if reservation is None:

        raise HTTPException(
            status_code=404,
            detail="Reservation not found."
        )

    from app.simulation import protect_ticket
    protect_ticket(db,reservation.reference)
    allowed = ALLOWED_TRANSITIONS.get(
        reservation.status,
        set()
    )

    if request.status not in allowed:

        raise HTTPException(
            status_code=409,
            detail="Invalid reservation status transition."
        )

    if db.query(ParkingSession.id).filter_by(reservation_id=reservation.id).first():
        raise HTTPException(409, "This booking is managed through its parking session.")
    if request.status == "CONFIRMED" and reservation.end_at <= datetime.now(timezone.utc):
        raise HTTPException(409, "The reservation has already ended.")

    reservation.status = request.status

    reservation.updated_at = datetime.now(
        timezone.utc
    )

    db.commit()

    db.refresh(reservation)

    return reservation