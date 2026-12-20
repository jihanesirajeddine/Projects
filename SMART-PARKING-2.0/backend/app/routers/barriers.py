from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, HTTPException
from sqlalchemy.orm import Session
from fastapi import Depends

from app.database import get_db
from app.security import admin
from app.services.mqtt_service import commands_enabled


def command_access(user=Depends(admin),db=Depends(get_db)):
    if not commands_enabled():
        raise HTTPException(403, "Controls require a private authenticated TLS broker and explicit activation.")
    from app.simulation import config
    if config(db,True)['mode']!='real':
        raise HTTPException(409,'Physical commands disabled during simulation.')


from app.models.parking_place import ParkingPlace
from app.schemas.barrier import (
    BarrierActionResponse,
    BarrierCommandRequest,
    BarrierModeRequest,
    BarrierStatusResponse,
)
from app.services.barrier_service import (
    get_barrier_status,
    send_barrier_command,
    set_barrier_mode,
)

router = APIRouter(
    prefix="/api/v1/barriers",
    tags=["Barriers"],
)


@router.get("/status", response_model=BarrierStatusResponse)
def read_barrier_status():
    """Return the latest barrier status received from the ESP32."""
    return get_barrier_status()


@router.post("/mode", response_model=BarrierActionResponse, dependencies=[Depends(command_access)])
def change_barrier_mode(request: BarrierModeRequest):
    """Publish AUTO or MANUAL mode to the ESP32."""
    try:
        return set_barrier_mode(request.mode)
    except ConnectionError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error


@router.post("/command", response_model=BarrierActionResponse, dependencies=[Depends(command_access)])
def control_barrier(
    request: BarrierCommandRequest,
    db: Session = Depends(get_db),
):
    """Publish an OPEN/CLOSE command for one barrier in MANUAL mode."""
    if request.barrier == "entry" and request.action == "OPEN":
        free_places = (
            db.query(ParkingPlace)
            .filter(
                ParkingPlace.place_code.in_(("P1", "P2", "P3", "P4")),
                ParkingPlace.status == "free",
                ParkingPlace.updated_at >= datetime.now(timezone.utc) - timedelta(seconds=10),
                ParkingPlace.updated_at <= datetime.now(timezone.utc),
            )
            .count()
        )
        if free_places <= 0:
            raise HTTPException(
                status_code=409,
                detail="Entry denied: the parking is full or no free place is currently registered.",
            )

    try:
        return send_barrier_command(request.barrier, request.action)
    except ConnectionError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except PermissionError as error:
        raise HTTPException(status_code=409, detail=str(error)) from error
    except ValueError as error:
        raise HTTPException(status_code=422, detail=str(error)) from error
