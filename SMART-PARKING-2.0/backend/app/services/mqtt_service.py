import json
import logging
import math

import paho.mqtt.client as mqtt

from datetime import datetime, timezone

from app.config import settings
from app.database import SessionLocal

from app.models import (
    ParkingPlace,
    ParkingEvent,
    ParkingSnapshot,
    SensorReading,
    MQTTMessage,
)

logger = logging.getLogger(__name__)

mqtt_client = None

# ==========================================
# 1. CONFIGURATION DU SYSTEME
# ==========================================

EXPECTED_PLACE_COUNT = 4
EXPECTED_SENSOR_COUNT = 6

PARKING_THRESHOLD = 15.0
GATE_THRESHOLD = 20.0


# ==========================================
# 2. ETAT DE LA CONNEXION MQTT
# ==========================================

def is_mqtt_connected():

    return (
        mqtt_client is not None
        and mqtt_client.is_connected()
    )


# ==========================================
# PUBLICATION DES COMMANDES MQTT
# ==========================================

def get_mqtt_topic(suffix: str) -> str:

    """Build a device topic from the configured wildcard subscription."""

    prefix = settings.MQTT_TOPIC.strip().rstrip("/")

    if prefix.endswith("/#"):
        prefix = prefix[:-2]
    elif prefix.endswith("#"):
        prefix = prefix[:-1].rstrip("/")

    return f"{prefix}/{suffix.lstrip('/')}"


def publish_mqtt_message(topic_suffix: str, payload: dict):

    """Publish a non-retained JSON command to the ESP32."""

    if not is_mqtt_connected():
        return {"published": False, "reason": "MQTT broker is disconnected"}

    topic = get_mqtt_topic(topic_suffix)

    try:
        message_info = mqtt_client.publish(
            topic,
            json.dumps(payload),
            qos=1,
            retain=False,
        )

        if message_info.rc != mqtt.MQTT_ERR_SUCCESS:
            logger.error("MQTT PUBLISH FAILED | Topic: %s | rc: %s", topic, message_info.rc)
            return {"published": False, "reason": f"MQTT publish failed (rc={message_info.rc})"}

        logger.info("MQTT COMMAND PUBLISHED | Topic: %s | Payload: %s", topic, payload)

        return {
            "published": True,
            "topic": topic,
            "message_id": message_info.mid,
        }

    except Exception as error:
        logger.exception("MQTT COMMAND PUBLISH ERROR | Topic: %s", topic)
        return {"published": False, "reason": str(error)}


# ==========================================
# 3. CONNEXION AU BROKER
# ==========================================

def on_connect(client, userdata, flags, reason_code, properties):

    if reason_code.is_failure:

        logger.error(
            "MQTT connection failed: %s",
            reason_code
        )

        return

    logger.info("MQTT CONNECTED SUCCESSFULLY")

    result, mid = client.subscribe(
        settings.MQTT_TOPIC,
        qos=0
    )

    if result == mqtt.MQTT_ERR_SUCCESS:

        logger.info(
            "SUBSCRIBED TO: %s",
            settings.MQTT_TOPIC
        )

    else:

        logger.error("MQTT SUBSCRIPTION FAILED")


# ==========================================
# 4. TRAITEMENT DES DONNEES DU PARKING
# ==========================================

def process_parking_data(db, data):

    places = data.get("places", {})

    if not isinstance(places, dict):

        raise ValueError("Invalid parking places format")

    now = datetime.now(timezone.utc)

    free_count = 0
    occupied_count = 0

    for place_code, new_status in places.items():

        place_code = str(place_code).upper()
        new_status = str(new_status).lower()

        if new_status not in ("free", "occupied"):

            logger.warning(
                "Invalid parking status: %s",
                new_status
            )

            continue

        if place_code not in ("P1", "P2", "P3", "P4"):

            logger.warning(
                "Unknown parking place: %s",
                place_code
            )

            continue

        if new_status == "occupied":
            occupied_count += 1
        else:
            free_count += 1

        event_type = (
            "occupied"
            if new_status == "occupied"
            else "freed"
        )

        place = (
            db.query(ParkingPlace)
            .filter(
                ParkingPlace.place_code == place_code
            )
            .first()
        )

        # ----------------------------------
        # Nouvelle place
        # ----------------------------------

        if place is None:

            place = ParkingPlace(
                place_code=place_code,
                status=new_status,
                last_changed_at=now,
                updated_at=now,
            )

            db.add(place)

            db.flush()

            db.add(
                ParkingEvent(
                    place_code=place_code,
                    event_type=event_type,
                    occurred_at=now,
                )
            )

        # ----------------------------------
        # Place existante
        # ----------------------------------

        else:

            if place.status != new_status:

                place.status = new_status

                place.last_changed_at = now

                db.add(
                    ParkingEvent(
                        place_code=place_code,
                        event_type=event_type,
                        occurred_at=now,
                    )
                )

            place.updated_at = now

    db.flush()

    # ======================================
    # CREATION SNAPSHOT
    # ======================================

    total = EXPECTED_PLACE_COUNT

    # Utiliser les compteurs reÃ§us si cohÃ©rents
    received_free = data.get("free_places")
    received_occupied = data.get("occupied_places")

    if (
        received_free is not None
        and received_occupied is not None
        and int(received_free) + int(received_occupied) == total
    ):

        free_count = int(received_free)
        occupied_count = int(received_occupied)

    db.add(
        ParkingSnapshot(
            total_places=total,
            free_places=free_count,
            occupied_places=occupied_count,
            recorded_at=now,
        )
    )

    logger.info(
        "PARKING UPDATED | FREE: %s | OCCUPIED: %s",
        free_count,
        occupied_count
    )


# ==========================================
# 5. TRAITEMENT DES DONNEES DES CAPTEURS
# ==========================================

def process_sensor_data(db, data):

    distances = data.get("distances")

    if not isinstance(distances, list):

        raise ValueError(
            "Invalid sensor distances format"
        )

    if len(distances) != EXPECTED_SENSOR_COUNT:

        raise ValueError(
            f"Expected {EXPECTED_SENSOR_COUNT} sensors, "
            f"received {len(distances)}"
        )

    now = datetime.now(timezone.utc)

    for index, raw_distance in enumerate(distances):

        sensor_number = index + 1

        # ----------------------------------
        # Validation distance
        # ----------------------------------

        try:

            distance = float(raw_distance)

        except (TypeError, ValueError):

            distance = -1.0

        if not math.isfinite(distance):

            distance = -1.0

        # -1 signifie absence d'echo
        valid_distance = (
            distance
            if distance > 0
            else None
        )

        # ----------------------------------
        # Seuil selon le capteur
        # ----------------------------------

        if sensor_number <= 4:

            threshold = PARKING_THRESHOLD

        else:

            threshold = GATE_THRESHOLD

        detected = (
            valid_distance is not None
            and valid_distance < threshold
        )

        # ----------------------------------
        # Enregistrement
        # ----------------------------------

        reading = SensorReading(

            sensor_number=sensor_number,

            distance_cm=valid_distance,

            detected=detected,

            measured_at=now,
        )

        db.add(reading)

    db.flush()

    logger.info(
        "SENSOR DATA SAVED | COUNT: %s",
        EXPECTED_SENSOR_COUNT
    )


# ==========================================
# 6. RECEPTION DES MESSAGES MQTT
# ==========================================

def on_message(client, userdata, message):

    try:

        raw_payload = (
            message.payload
            .decode("utf-8")
            .strip()
        )

        logger.info(
            "MQTT MESSAGE RECEIVED | Topic: %s | Payload: %s",
            message.topic,
            raw_payload
        )

        # ----------------------------------
        # Conversion JSON
        # ----------------------------------

        try:

            payload = json.loads(raw_payload)

        except json.JSONDecodeError:

            payload = raw_payload

        # ----------------------------------
        # Enregistrement et traitement
        # ----------------------------------

        with SessionLocal() as db:

            db.add(
                MQTTMessage(
                    topic=message.topic,
                    payload=payload,
                )
            )

            # Donnees parking
            if message.topic.endswith("/parking/status"):

                if not isinstance(payload, dict):

                    raise ValueError(
                        "Parking payload must be a JSON object"
                    )

                process_parking_data(db, payload)

            # Donnees capteurs
            elif message.topic.endswith("/sensors/all"):

                if not isinstance(payload, dict):

                    raise ValueError(
                        "Sensor payload must be a JSON object"
                    )

                process_sensor_data(db, payload)

            # Etats des barrieres et disponibilite
            elif message.topic.endswith("/barriers/status"):

                if not isinstance(payload, dict):
                    raise ValueError("Barrier status payload must be a JSON object")

                logger.info(
                    "BARRIER STATUS | ENTRY: %s | EXIT: %s | MODE: %s",
                    payload.get("entry", "UNKNOWN"),
                    payload.get("exit", "UNKNOWN"),
                    payload.get("mode", "UNKNOWN"),
                )

            elif message.topic.endswith("/system/availability"):

                logger.info("ESP32 AVAILABILITY: %s", payload)

            db.commit()

    except Exception:

        logger.exception(
            "MQTT MESSAGE PROCESSING ERROR | Topic: %s",
            message.topic
        )


# ==========================================
# 7. DECONNEXION MQTT
# ==========================================

def on_disconnect(
    client,
    userdata,
    disconnect_flags,
    reason_code,
    properties
):

    if reason_code.is_failure:

        logger.warning(
            "MQTT DISCONNECTED: %s",
            reason_code
        )

    else:

        logger.info("MQTT DISCONNECTED")


# ==========================================
# 8. INITIALISATION DU CLIENT MQTT
# ==========================================

def start_mqtt_service():

    global mqtt_client

    if mqtt_client is not None:

        return

    mqtt_client = mqtt.Client(

        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,

        client_id="smartparking2-fastapi-backend",
    )

    mqtt_client.on_connect = on_connect

    mqtt_client.on_message = on_message

    mqtt_client.on_disconnect = on_disconnect

    mqtt_client.reconnect_delay_set(

        min_delay=1,

        max_delay=30,
    )

    logger.info(
        "Connecting to MQTT broker %s:%s",
        settings.MQTT_BROKER,
        settings.MQTT_PORT
    )

    try:

        mqtt_client.connect_async(

            settings.MQTT_BROKER,

            settings.MQTT_PORT,

            keepalive=60,
        )

        mqtt_client.loop_start()

        logger.info("MQTT SERVICE STARTED")

    except Exception:

        logger.exception("MQTT SERVICE START ERROR")

        mqtt_client = None


# ==========================================
# 9. ARRET DU CLIENT MQTT
# ==========================================

def stop_mqtt_service():

    global mqtt_client

    if mqtt_client is not None:

        try:

            mqtt_client.disconnect()

            mqtt_client.loop_stop()

        finally:

            mqtt_client = None

        logger.info("MQTT SERVICE STOPPED")
