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


def _normalize_state(value: Any, allowed: set[str], fallback: str) -> str:
    if not isinstance(value, str):
        return fallback
    normalized = value.strip().upper()
    return normalized if normalized in allowed else fallback


def record_barrier_status(payload: dict[str, Any]) -> None:
    """Store the latest status reported by the ESP32 over MQTT."""
    if not isinstance(payload, dict):
        raise ValueError("Barrier status must be a JSON object")

    with _state_lock:
        entry = _normalize_state(
            payload.get("entry"), {"OPEN", "CLOSED"}, _barrier_state["entry"]
        )
        exit_state = _normalize_state(
            payload.get("exit"), {"OPEN", "CLOSED"}, _barrier_state["exit"]
        )
        mode = _normalize_state(
            payload.get("mode"), {"AUTO", "MANUAL"}, _barrier_state["mode"]
        )

        _barrier_state.update(
            {
                "entry": entry,
                "exit": exit_state,
                "mode": mode,
                "last_updated": datetime.now(timezone.utc),
            }
        )


def get_barrier_status() -> dict[str, Any]:
    with _state_lock:
        result = dict(_barrier_state)

    result["mqtt_connected"] = is_mqtt_connected()
    return result


def set_barrier_mode(mode: str) -> dict[str, Any]:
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
