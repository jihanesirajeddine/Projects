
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
# 1. CONFIGURATION DU NOUVEAU CIRCUIT
# ==========================================

EXPECTED_PARKING_PLACES = 4
EXPECTED_SENSOR_COUNT = 6

EXPECTED_PLACE_CODES = tuple(
    f"P{i}" for i in range(1, EXPECTED_PARKING_PLACES + 1)
)

PARKING_THRESHOLD = 15.0
BARRIER_THRESHOLD = 20.0


# ==========================================
# 2. CONNEXION AU BROKER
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

        logger.error(
            "MQTT SUBSCRIPTION FAILED: %s",
            result
        )


# ==========================================
# 3. TRAITEMENT DES DONNEES DU PARKING
# ==========================================

def process_parking_data(db, data):

    if not isinstance(data, dict):
        raise ValueError("Invalid parking payload")

    places = data.get("places")

    if not isinstance(places, dict):
        raise ValueError("Invalid parking places format")

    # Vérification du nombre de places
    received_codes = set(places.keys())
    expected_codes = set(EXPECTED_PLACE_CODES)

    if received_codes != expected_codes:

        missing = expected_codes - received_codes
        unexpected = received_codes - expected_codes

        raise ValueError(
            f"Invalid parking configuration. "
            f"Missing places: {missing}. "
            f"Unexpected places: {unexpected}."
        )

    # Vérification du nombre total
    total = int(
        data.get(
            "total_places",
            EXPECTED_PARKING_PLACES
        )
    )

    if total != EXPECTED_PARKING_PLACES:

        raise ValueError(
            f"Expected {EXPECTED_PARKING_PLACES} places, "
            f"received {total}"
        )

    # Vérification des statuts
    for place_code, status in places.items():

        if status not in ("free", "occupied"):

            raise ValueError(
                f"Invalid status for {place_code}: {status}"
            )

    now = datetime.now(timezone.utc)

    # Calcul des statistiques à partir des places réelles
    free = sum(
        1 for status in places.values()
        if status == "free"
    )

    occupied = sum(
        1 for status in places.values()
        if status == "occupied"
    )

    # Vérification des statistiques envoyées par ESP32
    reported_free = data.get("free_places")
    reported_occupied = data.get("occupied_places")

    if reported_free is not None:

        if int(reported_free) != free:

            logger.warning(
                "FREE PLACES MISMATCH: ESP32=%s, calculated=%s",
                reported_free,
                free
            )

    if reported_occupied is not None:

        if int(reported_occupied) != occupied:

            logger.warning(
                "OCCUPIED PLACES MISMATCH: ESP32=%s, calculated=%s",
                reported_occupied,
                occupied
            )

    # ======================================
    # MISE A JOUR DES QUATRE PLACES
    # ======================================

    for place_code, new_status in places.items():

        # Correspondance avec les événements PostgreSQL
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

        if place is None:

            # Création d'une nouvelle place
            place = ParkingPlace(
                place_code=place_code,
                status=new_status,
                last_changed_at=now,
                updated_at=now,
            )

            db.add(place)
            db.flush()

            # Enregistrement de l'événement initial
            db.add(
                ParkingEvent(
                    place_code=place_code,
                    event_type=event_type,
                    occurred_at=now,
                )
            )

        else:

            # Enregistrer uniquement un véritable changement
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
    # ENREGISTREMENT DU SNAPSHOT
    # ======================================

    db.add(
        ParkingSnapshot(
            total_places=EXPECTED_PARKING_PLACES,
            free_places=free,
            occupied_places=occupied,
            recorded_at=now,
        )
    )

    logger.info(
        "PARKING UPDATED | TOTAL: %s | FREE: %s | OCCUPIED: %s",
        EXPECTED_PARKING_PLACES,
        free,
        occupied
    )


# ==========================================
# 4. TRAITEMENT DES DONNEES DES CAPTEURS
# ==========================================

def process_sensor_data(db, data):

    if not isinstance(data, dict):
        raise ValueError("Invalid sensor payload")

    distances = data.get("distances")

    if not isinstance(distances, list):

        raise ValueError(
            "Invalid sensor distances format"
        )

    # Vérification des six capteurs
    if len(distances) != EXPECTED_SENSOR_COUNT:

        raise ValueError(
            f"Expected {EXPECTED_SENSOR_COUNT} sensors, "
            f"received {len(distances)}"
        )

    now = datetime.now(timezone.utc)

    # ======================================
    # ENREGISTREMENT DES SIX CAPTEURS
    # ======================================

    for index, raw_distance in enumerate(distances):

        # Vérification de la valeur reçue
        if isinstance(raw_distance, bool):
            raise ValueError(
                f"Invalid distance for sensor {index + 1}"
            )

        try:

            distance = float(raw_distance)

        except (TypeError, ValueError):

            raise ValueError(
                f"Invalid distance for sensor {index + 1}: "
                f"{raw_distance}"
            )

        if not math.isfinite(distance):

            raise ValueError(
                f"Non-finite distance for sensor {index + 1}"
            )

        # -1 ou valeur négative = absence d'écho
        valid_distance = (
            distance if distance > 0 else None
        )

        # ==================================
        # SEUIL SELON LE TYPE DE CAPTEUR
        # ==================================

        if index < EXPECTED_PARKING_PLACES:

            # Capteurs 1 à 4 : places
            threshold = PARKING_THRESHOLD

        else:

            # Capteurs 5 et 6 : barrières
            threshold = BARRIER_THRESHOLD

        # Détection
        detected = (
            valid_distance is not None
            and valid_distance < threshold
        )

        # Enregistrement PostgreSQL
        reading = SensorReading(
            sensor_number=index + 1,
            distance_cm=valid_distance,
            detected=detected,
            measured_at=now,
        )

        db.add(reading)

        logger.debug(
            "SENSOR %s | DISTANCE: %s | DETECTED: %s",
            index + 1,
            valid_distance,
            detected
        )

    db.flush()

    logger.info(
        "SENSOR DATA SAVED | %s SENSORS",
        EXPECTED_SENSOR_COUNT
    )


# ==========================================
# 5. RECEPTION DES MESSAGES MQTT
# ==========================================

def on_message(client, userdata, message):

    try:

        raw_payload = message.payload.decode(
            "utf-8"
        ).strip()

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

        with SessionLocal() as db:

            # ==================================
            # SAUVEGARDE DU MESSAGE MQTT BRUT
            # ==================================

            db.add(
                MQTTMessage(
                    topic=message.topic,
                    payload=payload,
                )
            )

            # Sauvegarder le message même si
            # son traitement métier échoue ensuite
            db.commit()

            try:

                # ==================================
                # TRAITEMENT PARKING
                # ==================================

                if message.topic.endswith(
                    "/parking/status"
                ):

                    if not isinstance(payload, dict):

                        raise ValueError(
                            "Parking payload must be a JSON object"
                        )

                    process_parking_data(db, payload)

                # ==================================
                # TRAITEMENT CAPTEURS
                # ==================================

                elif message.topic.endswith(
                    "/sensors/all"
                ):

                    if not isinstance(payload, dict):

                        raise ValueError(
                            "Sensor payload must be a JSON object"
                        )

                    process_sensor_data(db, payload)

                # ==================================
                # COMMIT DES DONNEES METIER
                # ==================================

                db.commit()

            except Exception:

                db.rollback()
                raise

    except Exception:

        logger.exception(
            "MQTT MESSAGE PROCESSING ERROR | Topic: %s",
            message.topic,
        )


# ==========================================
# 6. INITIALISATION DU CLIENT MQTT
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
# 7. ARRET DU CLIENT MQTT
# ==========================================

def stop_mqtt_service():

    global mqtt_client

    if mqtt_client is not None:

        mqtt_client.disconnect()
        mqtt_client.loop_stop()

        mqtt_client = None

        logger.info("MQTT SERVICE STOPPED")
