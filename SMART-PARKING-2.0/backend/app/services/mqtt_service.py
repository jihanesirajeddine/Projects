
import json
import logging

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
# 1. CONNEXION AU BROKER
# ==========================================

def on_connect(client, userdata, flags, reason_code, properties):

    if reason_code.is_failure:
        logger.error("MQTT connection failed: %s", reason_code)
        return

    logger.info("MQTT CONNECTED SUCCESSFULLY")

    client.subscribe(settings.MQTT_TOPIC, qos=0)

    logger.info("SUBSCRIBED TO: %s", settings.MQTT_TOPIC)


# ==========================================
# 2. TRAITEMENT DU PARKING
# ==========================================


def process_parking_data(db, data):

    places = data.get("places", {})

    if not isinstance(places, dict):
        raise ValueError("Invalid parking places format")

    now = datetime.now(timezone.utc)

    for place_code, new_status in places.items():

        if new_status not in ("free", "occupied"):
            logger.warning("Invalid parking status: %s", new_status)
            continue

        # Mapping between parking status and event type
        event_type = (
            "occupied" if new_status == "occupied"
            else "freed"
        )

        place = (
            db.query(ParkingPlace)
            .filter(ParkingPlace.place_code == place_code)
            .first()
        )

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

    total = int(data.get("total_places", len(places)))
    free = int(data.get("free_places", 0))
    occupied = int(data.get("occupied_places", 0))

    db.add(
        ParkingSnapshot(
            total_places=total,
            free_places=free,
            occupied_places=occupied,
            recorded_at=now,
        )
    )


# ==========================================
# 3. TRAITEMENT DES DONNEES DES CAPTEURS
# ==========================================

def process_sensor_data(db, data):

    distances = data.get("distances")

    if not isinstance(distances, list):
        raise ValueError("Invalid sensor distances format")

    if len(distances) != 8:
        raise ValueError(
            f"Expected 8 sensors, received {len(distances)}"
        )

    now = datetime.now(timezone.utc)

    for index, raw_distance in enumerate(distances):

        distance = float(raw_distance)

        # -1 signifie absence d'écho
        valid_distance = distance if distance > 0 else None

        # Même seuil que dans le programme ESP32
        detected = (
            valid_distance is not None
            and valid_distance < 15.0
        )

        reading = SensorReading(
            sensor_number=index + 1,
            distance_cm=valid_distance,
            detected=detected,
            measured_at=now,
        )

        db.add(reading)

    db.flush()
    

# ==========================================
# 3. RECEPTION DES MESSAGES MQTT
# ==========================================


def on_message(client, userdata, message):

    try:

        raw_payload = message.payload.decode("utf-8").strip()

        logger.info(
            "MQTT MESSAGE RECEIVED | Topic: %s | Payload: %s",
            message.topic,
            raw_payload,
        )

        # Accepter JSON et messages texte simples
        try:
            payload = json.loads(raw_payload)

        except json.JSONDecodeError:
            payload = raw_payload

        # Tous les messages doivent être enregistrés
        with SessionLocal() as db:

            db.add(
                MQTTMessage(
                    topic=message.topic,
                    payload=payload,
                )
            )


            # Traitement des données du parking
            if message.topic.endswith("/parking/status"):

                if not isinstance(payload, dict):
                    raise ValueError("Parking payload must be a JSON object")

                process_parking_data(db, payload)


            # Traitement des données des capteurs
            elif message.topic.endswith("/sensors/all"):

                if not isinstance(payload, dict):
                    raise ValueError("Sensor payload must be a JSON object")

                process_sensor_data(db, payload)

            db.commit()

    except Exception:

        logger.exception(
            "MQTT MESSAGE PROCESSING ERROR | Topic: %s",
            message.topic,
        )


# ==========================================
# 4. INITIALISATION DU CLIENT MQTT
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

    mqtt_client.reconnect_delay_set(
        min_delay=1,
        max_delay=30,
    )

    logger.info(
        "Connecting to MQTT broker %s:%s",
        settings.MQTT_BROKER,
        settings.MQTT_PORT,
    )

    mqtt_client.connect_async(
        settings.MQTT_BROKER,
        settings.MQTT_PORT,
        keepalive=60,
    )

    mqtt_client.loop_start()


# ==========================================
# 5. ARRET DU CLIENT MQTT
# ==========================================

def stop_mqtt_service():

    global mqtt_client

    if mqtt_client is not None:

        mqtt_client.disconnect()
        mqtt_client.loop_stop()

        mqtt_client = None

        logger.info("MQTT SERVICE STOPPED")
