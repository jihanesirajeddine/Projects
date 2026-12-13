import secrets

from datetime import datetime, timezone

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from app.database import get_db

from app.models.parking_session import ParkingSession
from app.models.parking_place import ParkingPlace
from app.models.reservation import Reservation
from app.models.parking_event import ParkingEvent
from app.models.vehicle import Vehicle

from app.schemas.session import (
    SessionCreate,
    SessionResponse,
    EntryConfirmation,
    ExitConfirmation,
    PaymentSettlement,
)


router = APIRouter(
    prefix="/api/v1/sessions",
    tags=["Parking Sessions"]
)


ACTIVE_STATUSES = (
    "PENDING_ENTRY",
    "ACTIVE",
    "PAYMENT_PENDING",
)


def generate_reference():

    date_part = datetime.now(
        timezone.utc
    ).strftime("%Y%m%d")

    random_part = secrets.token_hex(3).upper()

    return f"SES-{date_part}-{random_part}"


def get_session_or_404(db, session_id):

    parking_session = (
        db.query(ParkingSession)
        .filter(
            ParkingSession.id == session_id
        )
        .with_for_update()
        .first()
    )

    if parking_session is None:

        raise HTTPException(
            status_code=404,
            detail="Parking session not found."
        )

    return parking_session


# ==========================================
# 1. SESSION STATISTICS
# ==========================================

@router.get("/summary")
def get_sessions_summary(
    db: Session = Depends(get_db)
):

    sessions = db.query(ParkingSession).all()

    return {

        "total_sessions": len(sessions),

        "pending_entry": sum(
            s.status == "PENDING_ENTRY"
            for s in sessions
        ),

        "active_sessions": sum(
            s.status == "ACTIVE"
            for s in sessions
        ),

        "payment_pending": sum(
            s.status == "PAYMENT_PENDING"
            for s in sessions
        ),

        "closed_sessions": sum(
            s.status == "CLOSED"
            for s in sessions
        ),

        "disputed_sessions": sum(
            s.status == "DISPUTED"
            for s in sessions
        ),

    }


# ==========================================
# 2. GET ALL SESSIONS
# ==========================================

@router.get(
    "/",
    response_model=list[SessionResponse]
)
def get_sessions(

    status: str | None = Query(
        default=None,
        pattern="^(PENDING_ENTRY|ACTIVE|PAYMENT_PENDING|CLOSED|DISPUTED)$"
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

    query = db.query(ParkingSession)

    if status:

        query = query.filter(
            ParkingSession.status == status
        )

    if place_code:

        query = query.filter(
            ParkingSession.place_code == place_code
        )

    if q:

        search = f"%{q.strip()}%"

        query = query.filter(
            ParkingSession.reference.ilike(search)
            |
            ParkingSession.vehicle_plate.ilike(search)
        )

    return (
        query
        .order_by(
            ParkingSession.created_at.desc()
        )
        .offset(offset)
        .limit(limit)
        .all()
    )


# ==========================================
# 3. CREATE PENDING ENTRY SESSION
# ==========================================

@router.post(
    "/",
    response_model=SessionResponse,
    status_code=201
)
def create_session(

    request: SessionCreate,

    db: Session = Depends(get_db),

):

    place = (
        db.query(ParkingPlace)
        .filter(
            ParkingPlace.place_code == request.place_code
        )
        .with_for_update()
        .first()
    )

    if place is None:

        raise HTTPException(
            status_code=404,
            detail="Parking place not found."
        )

    if place.status != "free":

        raise HTTPException(
            status_code=409,
            detail="Parking place is not physically available."
        )

    existing_session = (
        db.query(ParkingSession)
        .filter(
            ParkingSession.place_code == request.place_code,
            ParkingSession.status.in_(ACTIVE_STATUSES)
        )
        .first()
    )

    if existing_session:

        raise HTTPException(
            status_code=409,
            detail="This place already has an active session."
        )

    vehicle_plate = request.vehicle_plate

    if request.reservation_id is not None:

        reservation = (
            db.query(Reservation)
            .filter(
                Reservation.id == request.reservation_id
            )
            .with_for_update()
            .first()
        )

        if reservation is None:

            raise HTTPException(
                status_code=404,
                detail="Reservation not found."
            )

        if reservation.status != "CONFIRMED":

            raise HTTPException(
                status_code=409,
                detail="Reservation is not confirmed."
            )

        if reservation.place_code != request.place_code:

            raise HTTPException(
                status_code=409,
                detail="Reservation place does not match."
            )

        if (
            vehicle_plate
            and vehicle_plate != reservation.vehicle_plate
        ):

            raise HTTPException(
                status_code=409,
                detail="Vehicle plate does not match reservation."
            )

        vehicle_plate = reservation.vehicle_plate

    now = datetime.now(timezone.utc)
    if request.reservation_id is not None:
        if not reservation.start_at <= now < reservation.end_at:
            raise HTTPException(409, "Outside the confirmed reservation window.")
        if db.query(ParkingSession.id).filter_by(reservation_id=reservation.id).first():
            raise HTTPException(409, "This reservation already has a session.")
    elif db.query(Reservation.id).filter(
        Reservation.place_code == place.place_code,
        Reservation.status == "CONFIRMED",
        Reservation.start_at <= now, Reservation.end_at > now,
    ).first():
        raise HTTPException(409, "This place is reserved. Select Existing Reservation.")

    vehicle = None
    if vehicle_plate:
        vehicle_plate = " ".join(vehicle_plate.upper().split())
        vehicle = db.query(Vehicle).filter_by(plate_number=vehicle_plate).with_for_update().first()
        if db.query(ParkingSession.id).filter(
            ParkingSession.vehicle_plate == vehicle_plate,
            ParkingSession.status.in_(ACTIVE_STATUSES),
        ).first():
            raise HTTPException(409, "This plate already has an open session.")

    parking_session = ParkingSession(
        vehicle_id=vehicle.id if vehicle else None,

        reference=generate_reference(),

        reservation_id=request.reservation_id,

        vehicle_plate=vehicle_plate,

        place_code=request.place_code,

        entry_source=request.entry_source,

        status="PENDING_ENTRY",

        payment_status="UNPAID",

        notes=request.notes,

    )

    try:

        db.add(parking_session)

        db.commit()

        db.refresh(parking_session)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="The parking place is already assigned."
        )

    return parking_session


# ==========================================
# 4. GET SESSION DETAILS
# ==========================================

@router.get(
    "/{session_id}",
    response_model=SessionResponse
)
def get_session(

    session_id: int,

    db: Session = Depends(get_db),

):

    parking_session = (
        db.query(ParkingSession)
        .filter(
            ParkingSession.id == session_id
        )
        .first()
    )

    if parking_session is None:

        raise HTTPException(
            status_code=404,
            detail="Parking session not found."
        )

    return parking_session


# ==========================================
def verified_event(db, session, request, *, entering):
    """Use the most recent transition for the assigned space and the server timestamp."""
    expected = "occupied" if entering else "freed"
    state = "occupied" if entering else "free"
    since = session.created_at if entering else session.exit_requested_at
    place = db.query(ParkingPlace).filter_by(
        place_code=session.place_code
    ).with_for_update().first()
    event = db.query(ParkingEvent).filter_by(place_code=session.place_code).order_by(
        ParkingEvent.occurred_at.desc(), ParkingEvent.id.desc()
    ).first()
    if (not place or place.status != state or not event or event.event_type != expected
            or str(event.id) != request.event_id or not since or event.occurred_at < since
            or event.occurred_at > datetime.now(timezone.utc)):
        raise HTTPException(409, f"Waiting for a new {expected} event on {session.place_code}.")
    if request.occurred_at and request.occurred_at != event.occurred_at:
        raise HTTPException(409, "Event timestamp mismatch.")
    return event


# 5. PHYSICAL ENTRY CONFIRMATION
# ==========================================

@router.post(
    "/{session_id}/entry-confirmation",
    response_model=SessionResponse
)
def confirm_entry(

    session_id: int,

    request: EntryConfirmation,

    db: Session = Depends(get_db),

):

    parking_session = get_session_or_404(
        db,
        session_id
    )

    if parking_session.status != "PENDING_ENTRY":

        raise HTTPException(
            status_code=409,
            detail="Session is not awaiting entry."
        )

    event = verified_event(db, parking_session, request, entering=True)
    parking_session.entry_event_id = str(event.id)
    parking_session.entry_at = event.occurred_at

    parking_session.status = "ACTIVE"

    parking_session.updated_at = datetime.now(
        timezone.utc
    )

    try:

        db.commit()

        db.refresh(parking_session)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Entry event has already been processed."
        )

    return parking_session


# ==========================================
# 6. REQUEST VEHICLE EXIT
# ==========================================

@router.post(
    "/{session_id}/exit-request",
    response_model=SessionResponse
)
def request_exit(

    session_id: int,

    db: Session = Depends(get_db),

):

    parking_session = get_session_or_404(
        db,
        session_id
    )

    if parking_session.status != "ACTIVE":

        raise HTTPException(
            status_code=409,
            detail="Only active sessions can request exit."
        )

    parking_session.status = "PAYMENT_PENDING"

    parking_session.exit_requested_at = datetime.now(
        timezone.utc
    )

    parking_session.updated_at = datetime.now(
        timezone.utc
    )

    db.commit()

    db.refresh(parking_session)

    return parking_session


# ==========================================
# 7. PHYSICAL EXIT CONFIRMATION
# ==========================================

@router.post(
    "/{session_id}/exit-confirmation",
    response_model=SessionResponse
)
def confirm_exit(

    session_id: int,

    request: ExitConfirmation,

    db: Session = Depends(get_db),

):

    parking_session = get_session_or_404(
        db,
        session_id
    )

    if parking_session.status != "PAYMENT_PENDING":

        raise HTTPException(
            status_code=409,
            detail="Session is not awaiting exit."
        )

    if parking_session.exit_at is not None:

        raise HTTPException(
            status_code=409,
            detail="Exit has already been confirmed."
        )

    event = verified_event(db, parking_session, request, entering=False)
    parking_session.exit_event_id = str(event.id)
    parking_session.exit_at = event.occurred_at

    if parking_session.reservation_id:
        reservation = db.query(Reservation).filter_by(
            id=parking_session.reservation_id
        ).with_for_update().first()
        if reservation and reservation.status == "CONFIRMED":
            reservation.status = "COMPLETED"
            reservation.updated_at = datetime.now(timezone.utc)

    if parking_session.payment_status in (
        "PAID",
        "WAIVED"
    ):

        parking_session.status = "CLOSED"

    parking_session.updated_at = datetime.now(
        timezone.utc
    )

    try:

        db.commit()

        db.refresh(parking_session)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Exit event has already been processed."
        )

    return parking_session


# ==========================================
# 8. PAYMENT SETTLEMENT
# ==========================================

@router.patch(
    "/{session_id}/payment-status",
    response_model=SessionResponse
)
def update_session_payment(

    session_id: int,

    request: PaymentSettlement,

    db: Session = Depends(get_db),

):

    parking_session = get_session_or_404(
        db,
        session_id
    )

    if parking_session.status not in (
        "PAYMENT_PENDING",
        "DISPUTED"
    ):

        raise HTTPException(
            status_code=409,
            detail="Session is not awaiting payment."
        )

    if parking_session.status == "DISPUTED":

        raise HTTPException(
            status_code=409,
            detail="Disputed sessions require manual resolution."
        )

    parking_session.amount_due = request.amount_due

    parking_session.amount_paid = request.amount_paid

    parking_session.payment_status = request.payment_status

    parking_session.payment_reference = (
        request.payment_reference
    )

    if (
        request.payment_status in ("PAID", "WAIVED")
        and parking_session.exit_at is not None
    ):

        parking_session.status = "CLOSED"

    parking_session.updated_at = datetime.now(
        timezone.utc
    )

    db.commit()

    db.refresh(parking_session)

    return parking_session