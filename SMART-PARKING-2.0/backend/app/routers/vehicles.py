from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
)

from sqlalchemy.orm import Session

from sqlalchemy import or_

from sqlalchemy.exc import IntegrityError

from app.database import get_db

from app.models.vehicle import Vehicle

from app.models.parking_session import ParkingSession

from app.schemas.vehicle import (
    VehicleCreate,
    VehicleUpdate,
    VehicleResponse,
)


router = APIRouter(
    prefix="/api/v1/vehicles",
    tags=["Vehicles"]
)


# ==========================================
# 1. VEHICLE STATISTICS
# ==========================================

@router.get("/summary")
def get_vehicle_summary(
    db: Session = Depends(get_db)
):

    total = db.query(Vehicle).count()

    registered = (
        db.query(Vehicle)
        .filter(Vehicle.user_id.isnot(None))
        .count()
    )

    anonymous = (
        db.query(Vehicle)
        .filter(Vehicle.user_id.is_(None))
        .count()
    )

    return {

        "total_vehicles": total,

        "registered_vehicles": registered,

        "anonymous_vehicles": anonymous,

    }


# ==========================================
# 2. GET ALL VEHICLES
# ==========================================

@router.get(
    "/",
    response_model=list[VehicleResponse]
)
def get_vehicles(

    q: str | None = Query(
        default=None,
        max_length=100
    ),

    user_id: int | None = Query(
        default=None,
        gt=0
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

    query = db.query(Vehicle)

    if q:

        search = f"%{q.strip()}%"

        query = query.filter(
            or_(
                Vehicle.plate_number.ilike(search),
                Vehicle.brand.ilike(search),
                Vehicle.model.ilike(search),
            )
        )

    if user_id is not None:

        query = query.filter(
            Vehicle.user_id == user_id
        )

    return (
        query
        .order_by(Vehicle.created_at.desc())
        .offset(offset)
        .limit(limit)
        .all()
    )


# ==========================================
# 3. REGISTER VEHICLE
# ==========================================

@router.post(
    "/",
    response_model=VehicleResponse,
    status_code=201
)
def create_vehicle(

    request: VehicleCreate,

    db: Session = Depends(get_db),

):

    existing = (
        db.query(Vehicle)
        .filter(
            Vehicle.plate_number ==
            request.plate_number
        )
        .first()
    )

    if existing:

        raise HTTPException(
            status_code=409,
            detail="This vehicle plate is already registered."
        )

    vehicle = Vehicle(

        user_id=request.user_id,

        plate_number=request.plate_number,

        brand=request.brand,

        model=request.model,

    )

    try:

        db.add(vehicle)

        db.commit()

        db.refresh(vehicle)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Vehicle registration conflict."
        )

    return vehicle


# ==========================================
# 4. GET VEHICLE DETAILS
# ==========================================

@router.get(
    "/{vehicle_id}",
    response_model=VehicleResponse
)
def get_vehicle(

    vehicle_id: int,

    db: Session = Depends(get_db),

):

    vehicle = (
        db.query(Vehicle)
        .filter(Vehicle.id == vehicle_id)
        .first()
    )

    if vehicle is None:

        raise HTTPException(
            status_code=404,
            detail="Vehicle not found."
        )

    return vehicle


# ==========================================
# 5. UPDATE VEHICLE
# ==========================================

@router.patch(
    "/{vehicle_id}",
    response_model=VehicleResponse
)
def update_vehicle(

    vehicle_id: int,

    request: VehicleUpdate,

    db: Session = Depends(get_db),

):

    vehicle = (
        db.query(Vehicle)
        .filter(Vehicle.id == vehicle_id)
        .first()
    )

    if vehicle is None:

        raise HTTPException(
            status_code=404,
            detail="Vehicle not found."
        )

    updates = request.model_dump(
        exclude_unset=True
    )

    if (
        "plate_number" in updates
        and updates["plate_number"] is not None
    ):

        existing = (
            db.query(Vehicle)
            .filter(
                Vehicle.plate_number ==
                updates["plate_number"],
                Vehicle.id != vehicle_id
            )
            .first()
        )

        if existing:

            raise HTTPException(
                status_code=409,
                detail="This plate belongs to another vehicle."
            )

    for field, value in updates.items():

        setattr(vehicle, field, value)

    try:

        db.commit()

        db.refresh(vehicle)

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=409,
            detail="Vehicle update conflict."
        )

    return vehicle


# ==========================================
# 6. VEHICLE PARKING HISTORY
# ==========================================

@router.get("/{vehicle_id}/sessions")
def get_vehicle_sessions(

    vehicle_id: int,

    limit: int = Query(
        default=100,
        ge=1,
        le=500
    ),

    db: Session = Depends(get_db),

):

    vehicle = (
        db.query(Vehicle)
        .filter(Vehicle.id == vehicle_id)
        .first()
    )

    if vehicle is None:

        raise HTTPException(
            status_code=404,
            detail="Vehicle not found."
        )

    sessions = (

        db.query(ParkingSession)

        .filter(

            or_(

                ParkingSession.vehicle_id == vehicle.id,

                (ParkingSession.vehicle_id.is_(None) &
                 (ParkingSession.vehicle_plate == vehicle.plate_number))

            )

        )

        .order_by(
            ParkingSession.created_at.desc()
        )

        .limit(limit)

        .all()

    )

    return {

        "vehicle_id": vehicle.id,

        "plate_number": vehicle.plate_number,

        "total_sessions": len(sessions),

        "sessions": [

            {

                "id": session.id,

                "reference": session.reference,

                "place_code": session.place_code,

                "status": session.status,

                "entry_at": session.entry_at,

                "exit_at": session.exit_at,

                "amount_due": session.amount_due,

                "amount_paid": session.amount_paid,

            }

            for session in sessions

        ]

    }


# ==========================================
# 7. DELETE VEHICLE
# ==========================================

@router.delete("/{vehicle_id}")
def delete_vehicle(

    vehicle_id: int,

    db: Session = Depends(get_db),

):

    vehicle = (
        db.query(Vehicle)
        .filter(Vehicle.id == vehicle_id)
        .first()
    )

    if vehicle is None:

        raise HTTPException(
            status_code=404,
            detail="Vehicle not found."
        )

    existing_sessions = (
        db.query(ParkingSession)
        .filter(

            or_(

                ParkingSession.vehicle_id == vehicle.id,

                (ParkingSession.vehicle_id.is_(None) &
                 (ParkingSession.vehicle_plate == vehicle.plate_number))

            )

        )
        .first()
    )

    if existing_sessions:

        raise HTTPException(
            status_code=409,
            detail=(
                "Vehicle cannot be deleted because "
                "parking history exists."
            )
        )

    db.delete(vehicle)

    db.commit()

    return {

        "message": "Vehicle deleted successfully.",

        "vehicle_id": vehicle_id

    }