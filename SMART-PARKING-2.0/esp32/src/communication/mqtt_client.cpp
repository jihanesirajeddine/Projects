
#include "mqtt_client.h"

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <string.h>

#include "barriers/servo.h"

// =====================================
// 1. CONFIGURATION BROKER
// =====================================

// true  = Wokwi / HiveMQ
// false = ESP32 physique / Docker

#define MQTT_USE_WOKWI_BROKER true

#if MQTT_USE_WOKWI_BROKER

const char* MQTT_SERVER = "broker.hivemq.com";

#else

const char* MQTT_SERVER = "192.168.1.157";

#endif

const int MQTT_PORT = 1883;

const char* MQTT_CLIENT_ID =
    "smartparking2-esp32-001";

// =====================================
// 2. TOPICS MQTT
// =====================================

const char* TOPIC_STATUS =
    "smartparking2/demo/parking/status";

const char* TOPIC_SENSORS =
    "smartparking2/demo/sensors/all";

const char* TOPIC_BARRIERS =
    "smartparking2/demo/barriers/status";

const char* TOPIC_AVAILABILITY =
    "smartparking2/demo/system/availability";

const char* TOPIC_ENTRY_SET =
    "smartparking2/demo/barriers/entry/set";

const char* TOPIC_EXIT_SET =
    "smartparking2/demo/barriers/exit/set";

const char* TOPIC_MODE =
    "smartparking2/demo/barriers/mode";

// =====================================
// 3. CLIENT MQTT
// =====================================

WiFiClient wifiClient;

PubSubClient mqttClient(wifiClient);

static int latestFreePlaces = 0;

// =====================================
// 4. PUBLICATION ETAT DES BARRIERES
// =====================================

void publishBarrierStatus() {

    if (!mqttClient.connected()) {
        return;
    }

    StaticJsonDocument<256> doc;

    doc["entry"] =
        isEntryBarrierOpen() ? "OPEN" : "CLOSED";

    doc["exit"] =
        isExitBarrierOpen() ? "OPEN" : "CLOSED";

    doc["mode"] =
        getBarrierMode() == MODE_AUTO
        ? "AUTO"
        : "MANUAL";

    char payload[256];

    serializeJson(doc, payload, sizeof(payload));

    mqttClient.publish(
        TOPIC_BARRIERS,
        payload,
        true
    );
}

// =====================================
// 5. TRAITEMENT DES COMMANDES MQTT
// =====================================

void mqttCallback(
    char* topic,
    byte* payload,
    unsigned int length
) {

    Serial.println();
    Serial.println("===== MQTT COMMAND RECEIVED =====");

    Serial.print("Topic: ");
    Serial.println(topic);

    // Conversion payload en texte
    char message[256];

    if (length >= sizeof(message)) {
        Serial.println("ERROR: Message too large");
        return;
    }

    memcpy(message, payload, length);
    message[length] = '\0';

    Serial.print("Payload: ");
    Serial.println(message);

    // Analyse JSON
    StaticJsonDocument<256> doc;

    DeserializationError error =
        deserializeJson(doc, message);

    if (error) {

        Serial.println("ERROR: Invalid JSON");
        return;
    }

    // =================================
    // COMMANDE MODE
    // =================================

    if (strcmp(topic, TOPIC_MODE) == 0) {

        const char* mode = doc["mode"];

        if (mode == nullptr) {
            Serial.println("ERROR: Missing mode");
            return;
        }

        if (strcmp(mode, "AUTO") == 0) {

            setBarrierMode(MODE_AUTO);

        }
        else if (strcmp(mode, "MANUAL") == 0) {

            setBarrierMode(MODE_MANUAL);

        }
        else {

            Serial.println("ERROR: Unknown mode");
            return;
        }

        publishBarrierStatus();

        return;
    }

    // =================================
    // COMMANDES BARRIERES
    // =================================

    const char* action = doc["action"];

    if (action == nullptr) {
        Serial.println("ERROR: Missing action");
        return;
    }

    bool open;

    if (strcmp(action, "OPEN") == 0) {

        open = true;

    }
    else if (strcmp(action, "CLOSE") == 0) {

        open = false;

    }
    else {

        Serial.println("ERROR: Unknown action");
        return;
    }

    bool accepted = false;

    if (strcmp(topic, TOPIC_ENTRY_SET) == 0) {

        accepted = commandEntryBarrier(
            open,
            latestFreePlaces
        );

    }
    else if (strcmp(topic, TOPIC_EXIT_SET) == 0) {

        commandExitBarrier(open);

        accepted = getBarrierMode() == MODE_MANUAL;

    }

    Serial.println(
        accepted
        ? "COMMAND ACCEPTED"
        : "COMMAND REJECTED"
    );

    publishBarrierStatus();
}

// =====================================
// 6. INITIALISATION MQTT
// =====================================

void initMQTT() {

    mqttClient.setServer(
        MQTT_SERVER,
        MQTT_PORT
    );

    mqttClient.setCallback(mqttCallback);

    mqttClient.setBufferSize(1024);

    Serial.println();
    Serial.println("===== MQTT INITIALIZATION =====");

    Serial.print("Broker: ");
    Serial.println(MQTT_SERVER);

    Serial.print("Port: ");
    Serial.println(MQTT_PORT);
}

// =====================================
// 7. VERIFICATION CONNEXION
// =====================================

bool isMQTTConnected() {

    return mqttClient.connected();
}

// =====================================
// 8. CONNEXION ET RECONNEXION
// =====================================

void maintainMQTT() {

    if (WiFi.status() != WL_CONNECTED) {
        return;
    }

    if (mqttClient.connected()) {

        mqttClient.loop();

        return;
    }

    static unsigned long lastAttempt = 0;

    if (millis() - lastAttempt < 5000) {
        return;
    }

    lastAttempt = millis();

    Serial.println("Connecting to MQTT...");

    if (mqttClient.connect(
            MQTT_CLIENT_ID,
            TOPIC_AVAILABILITY,
            1,
            true,
            "offline"
        )) {

        Serial.println("MQTT CONNECTED!");

        mqttClient.publish(
            TOPIC_AVAILABILITY,
            "online",
            true
        );

        // Souscriptions
        mqttClient.subscribe(TOPIC_ENTRY_SET);
        mqttClient.subscribe(TOPIC_EXIT_SET);
        mqttClient.subscribe(TOPIC_MODE);

        Serial.println("MQTT SUBSCRIPTIONS ACTIVE");

        publishBarrierStatus();

    }
    else {

        Serial.print("MQTT ERROR: ");
        Serial.println(mqttClient.state());
    }
}

// =====================================
// 9. PUBLICATION PARKING
// =====================================

void publishParkingData(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES],
    const float distances[NB_CAPTEURS]
) {

    latestFreePlaces = freePlaces;

    if (!mqttClient.connected()) {
        return;
    }

    StaticJsonDocument<512> parkingDoc;

    parkingDoc["free_places"] = freePlaces;
    parkingDoc["occupied_places"] = occupiedPlaces;
    parkingDoc["total_places"] = NB_PLACES;

    JsonObject places =
        parkingDoc.createNestedObject("places");

    for (int i = 0; i < NB_PLACES; i++) {

        char key[8];

        snprintf(key, sizeof(key), "P%d", i + 1);

        places[key] =
            occupied[i] ? "occupied" : "free";
    }

    char parkingPayload[512];

    serializeJson(
        parkingDoc,
        parkingPayload,
        sizeof(parkingPayload)
    );

    mqttClient.publish(
        TOPIC_STATUS,
        parkingPayload
    );

    // Distances capteurs
    StaticJsonDocument<384> sensorDoc;

    JsonArray distancesArray =
        sensorDoc.createNestedArray("distances");

    for (int i = 0; i < NB_CAPTEURS; i++) {

        distancesArray.add(distances[i]);
    }

    char sensorPayload[512];

    serializeJson(
        sensorDoc,
        sensorPayload,
        sizeof(sensorPayload)
    );

    mqttClient.publish(
        TOPIC_SENSORS,
        sensorPayload
    );

    // Etat des barrieres
    publishBarrierStatus();

    Serial.println("MQTT DATA PUBLISHED");
}
