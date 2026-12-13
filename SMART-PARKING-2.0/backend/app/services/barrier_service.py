import logging
from datetime import datetime, timezone
from threading import RLock
from typing import Any

from app.services.mqtt_service import is_mqtt_connected, publish_mqtt_message

logger = logging.getLogger(__name__)

# These topics must remain identical to esp32/src/communication/mqtt_client.cpp.
MQTT_BASE_TOPIC = "smartparking2/demo"
ENTRY_COMMAND_TOPIC = f"{MQTT_BASE_TOPIC}/barriers/entry/set"
EXIT_COMMAND_TOPIC = f"{MQTT_BASE_TOPIC}/barriers/exit/set"
MODE_COMMAND_TOPIC = f"{MQTT_BASE_TOPIC}/barriers/mode"

_state_lock = RLock()
_barrier_state: dict[str, Any] = {
    "entry": "UNKNOWN",
    "exit": "UNKNOWN",
    "mode": "UNKNOWN",
    "last_updated": None,
}


def reset_status():
    with _state_lock:
        _barrier_state.update(entry="UNKNOWN", exit="UNKNOWN", mode="UNKNOWN", last_updated=None)


def record_barrier_status(payload: dict[str, Any]) -> None:
    if not isinstance(payload, dict) or payload.get("mode") not in ("AUTO", "MANUAL") or any(
        payload.get(k) not in ("OPEN", "CLOSED") for k in ("entry", "exit")
    ):
        return
    with _state_lock:
        _barrier_state.update(
            entry=payload["entry"],
            exit=payload["exit"],
            mode=payload["mode"],
            last_updated=datetime.now(timezone.utc),
        )


def get_barrier_status() -> dict[str, Any]:
    with _state_lock:
        result = dict(_barrier_state)

    result["mqtt_connected"] = is_mqtt_connected()
    stamp = result["last_updated"]
    age = (datetime.now(timezone.utc) - stamp).total_seconds() if stamp else None
    result["stale"] = age is None or not 0 <= age <= 10
    result["device_online"] = result["mqtt_connected"] and not result["stale"]
    if not result["device_online"]:
        result.update(entry="UNKNOWN", exit="UNKNOWN", mode="UNKNOWN")
    return result


def set_barrier_mode(mode: str) -> dict[str, Any]:
    if not get_barrier_status()["device_online"]:
        raise ConnectionError("No recent ESP32 status")
    normalized = mode.strip().upper()
    if normalized not in {"AUTO", "MANUAL"}:
        raise ValueError("Mode must be AUTO or MANUAL")

    payload = {"mode": normalized}
    published = publish_mqtt_message(MODE_COMMAND_TOPIC, payload)

    if not published:
        raise ConnectionError("Unable to publish the mode command to MQTT")

    return {
        "published": True,
        "message": f"Mode {normalized} command sent to the ESP32.",
        "topic": MODE_COMMAND_TOPIC,
        "payload": payload,
    }


def send_barrier_command(barrier: str, action: str) -> dict[str, Any]:
    normalized_barrier = barrier.strip().lower()
    normalized_action = action.strip().upper()

    if normalized_barrier not in {"entry", "exit"}:
        raise ValueError("Barrier must be entry or exit")

    if normalized_action not in {"OPEN", "CLOSE"}:
        raise ValueError("Action must be OPEN or CLOSE")

    current = get_barrier_status()
    if current["mode"] != "MANUAL":
        raise PermissionError("Switch to MANUAL mode before controlling a barrier")

    topic = ENTRY_COMMAND_TOPIC if normalized_barrier == "entry" else EXIT_COMMAND_TOPIC
    payload = {"action": normalized_action}
    published = publish_mqtt_message(topic, payload)

    if not published:
        raise ConnectionError("Unable to publish the barrier command to MQTT")

    return {
        "published": True,
        "message": f"{normalized_barrier.title()} barrier {normalized_action.lower()} command sent.",
        "topic": topic,
        "payload": payload,
    }