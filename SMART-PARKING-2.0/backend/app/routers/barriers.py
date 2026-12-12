from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.mqtt_message import MQTTMessage
from app.models.parking_snapshot import ParkingSnapshot
from app.schemas.barriers import (
    BarrierCommandRequest,
    BarrierModeRequest,
    BarrierStatusResponse,
)
from app.services.mqtt_service import (
    get_mqtt_topic,
    is_mqtt_connected,
    publish_mqtt_message,
)

router = APIRouter(
    prefix="/api/v1/barriers",
    tags=["Barriers"],
)

STATUS_MAX_AGE_SECONDS = 10
PARKING_DATA_MAX_AGE_SECONDS = 10


def _latest_message(db: Session, topic_suffix: str):
    topic = get_mqtt_topic(topic_suffix)
    return (
        db.query(MQTTMessage)
        .filter(MQTTMessage.topic == topic)
        .order_by(MQTTMessage.received_at.desc(), MQTTMessage.id.desc())
        .first()
    )


def _is_recent(timestamp: datetime | None, max_age: int) -> bool:
    if timestamp is None:
        return False

    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=timezone.utc)

    age = (datetime.now(timezone.utc) - timestamp).total_seconds()
    return 0 <= age <= max_age


def _normalize_position(value):
    normalized = str(value or "").strip().upper()
    return normalized if normalized in {"OPEN", "CLOSED"} else None


def _read_status(db: Session):
    status_message = _latest_message(db, "barriers/status")
    availability_message = _latest_message(db, "system/availability")

    payload = status_message.payload if status_message else None
    if not isinstance(payload, dict):
        payload = {}

    availability = availability_message.payload if availability_message else None
    device_status_fresh = bool(
        status_message
        and _is_recent(status_message.received_at, STATUS_MAX_AGE_SECONDS)
    )

    mqtt_connected = is_mqtt_connected()
    device_online = (
        mqtt_connected
        and str(availability).strip().lower() == "online"
        and device_status_fresh
    )

    mode_value = str(payload.get("mode", "")).strip().upper()
    mode = mode_value if mode_value in {"AUTO", "MANUAL"} else None

    return {
        "mqtt_connected": mqtt_connected,
        "device_online": device_online,
        "mode": mode,
        "entry": _normalize_position(payload.get("entry")),
        "exit": _normalize_position(payload.get("exit")),
        "updated_at": status_message.received_at if status_message else None,
        "stale": not device_status_fresh,
    }


@router.get("/status", response_model=BarrierStatusResponse)
def get_barrier_status(db: Session = Depends(get_db)):
    """Return the latest retained barrier state received from the ESP32."""
    return _read_status(db)


@router.post("/mode")
def set_barrier_mode(
    request: BarrierModeRequest,
    db: Session = Depends(get_db),
):
    """Request AUTO or MANUAL mode on the ESP32."""
    state = _read_status(db)

    if not state["mqtt_connected"]:
        raise HTTPException(status_code=503, detail="MQTT broker is disconnected")

    if not state["device_online"]:
        raise HTTPException(status_code=503, detail="ESP32 is offline or its status is stale")

    result = publish_mqtt_message(
        "barriers/mode",
        {"mode": request.mode},
    )

    if not result["published"]:
        raise HTTPException(status_code=503, detail=result["reason"])

    return {
        "status": "published",
        "requested_mode": request.mode,
        "topic": result["topic"],
        "message": "Mode request published. Waiting for ESP32 status confirmation.",
    }


@router.post("/{barrier}/command")
def command_barrier(
    barrier: Literal["entry", "exit"],
    request: BarrierCommandRequest,
    db: Session = Depends(get_db),
):
    """Publish a manual OPEN/CLOSE command to one barrier."""
    state = _read_status(db)

    if not state["mqtt_connected"]:
        raise HTTPException(status_code=503, detail="MQTT broker is disconnected")

    if not state["device_online"]:
        raise HTTPException(status_code=503, detail="ESP32 is offline or its status is stale")

    if state["mode"] != "MANUAL":
        raise HTTPException(
            status_code=409,
            detail="Switch the barrier system to MANUAL mode before sending commands.",
        )

    if barrier == "entry" and request.action == "OPEN":
        snapshot = (
            db.query(ParkingSnapshot)
            .order_by(ParkingSnapshot.recorded_at.desc(), ParkingSnapshot.id.desc())
            .first()
        )

        if snapshot is None or not _is_recent(
            snapshot.recorded_at, PARKING_DATA_MAX_AGE_SECONDS
        ):
            raise HTTPException(
                status_code=503,
                detail="Recent parking availability is unavailable. Entry opening was blocked for safety.",
            )

        if snapshot.free_places <= 0:
            raise HTTPException(
                status_code=409,
                detail="The parking is full. Entry barrier opening was blocked.",
            )

    result = publish_mqtt_message(
        f"barriers/{barrier}/set",
        {"action": request.action},
    )

    if not result["published"]:
        raise HTTPException(status_code=503, detail=result["reason"])

    return {
        "status": "published",
        "barrier": barrier,
        "requested_action": request.action,
        "topic": result["topic"],
        "message": "Command published. The displayed position will update after the next ESP32 status message.",
    }
