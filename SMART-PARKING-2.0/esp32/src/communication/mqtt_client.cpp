
#include "mqtt_client.h"

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <string.h>

#include "barriers/servo.h"

// =====================================
// 1. CONFIGURATION BROKER MQTT
// =====================================

// true  = Wokwi / HiveMQ
// false = ESP32 physique / Docker

#define MQTT_USE_WOKWI_BROKER true

#if MQTT_USE_WOKWI_BROKER

const char* MQTT_SERVER = "broker.hivemq.com";

#else

const char* MQTT_SERVER = "192.168.1.157";

#endif

const uint16_t MQTT_PORT = 1883;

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
// 4. VERIFICATION CONNEXION MQTT
// =====================================

bool isMQTTConnected() {

    return mqttClient.connected();
}


// =====================================
// 5. DIAGNOSTIC DNS
// =====================================

void testBrokerConnection() {

    Serial.println();
    Serial.println("===== MQTT DNS DIAGNOSTIC =====");

    if (WiFi.status() != WL_CONNECTED) {

        Serial.println("ERROR: WiFi not connected");

        return;
    }

    IPAddress brokerIP;

    Serial.print("Resolving broker: ");
    Serial.println(MQTT_SERVER);

    if (WiFi.hostByName(MQTT_SERVER, brokerIP) == 1) {

        Serial.print("DNS SUCCESS - Broker IP: ");

        Serial.println(brokerIP);

    }
    else {

        Serial.println("DNS FAILED!");

        Serial.println("Check WiFi / Wokwi DNS configuration.");
    }

    Serial.println("===== END DNS DIAGNOSTIC =====");
}


// =====================================
// 6. PUBLICATION ETAT DES BARRIERES
// =====================================

void publishBarrierStatus() {

    if (!mqttClient.connected()) {
        return;
    }

    JsonDocument doc;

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

    bool published = mqttClient.publish(
        TOPIC_BARRIERS,
        payload,
        true
    );

    if (!published) {

        Serial.println("ERROR: Barrier status publication failed");

    }
}


// =====================================
// 7. TRAITEMENT DES COMMANDES MQTT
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

    // ---------------------------------
    // Conversion du message
    // ---------------------------------

    char message[256];

    if (length >= sizeof(message)) {

        Serial.println("ERROR: Message too large");

        return;
    }

    memcpy(message, payload, length);

    message[length] = '\0';

    Serial.print("Payload: ");

    Serial.println(message);


    // ---------------------------------
    // Analyse JSON
    // ---------------------------------

    JsonDocument doc;

    DeserializationError error =
        deserializeJson(doc, message);

    if (error) {

        Serial.print("JSON ERROR: ");

        Serial.println(error.c_str());

        return;
    }


    // =================================
    // 7.1 COMMANDE MODE AUTO / MANUAL
    // =================================

    if (strcmp(topic, TOPIC_MODE) == 0) {

        const char* mode =
            doc["mode"].as<const char*>();

        if (mode == nullptr) {

            Serial.println("ERROR: Missing mode");

            return;
        }

        if (strcmp(mode, "AUTO") == 0) {

            setBarrierMode(MODE_AUTO);

            Serial.println("MODE CHANGED TO AUTO");

        }

        else if (strcmp(mode, "MANUAL") == 0) {

            setBarrierMode(MODE_MANUAL);

            Serial.println("MODE CHANGED TO MANUAL");

        }

        else {

            Serial.println("ERROR: Unknown mode");

            return;
        }

        publishBarrierStatus();

        return;
    }


    // =================================
    // 7.2 COMMANDES DES BARRIERES
    // =================================

    const char* action =
        doc["action"].as<const char*>();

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


    // ---------------------------------
    // Execution commande
    // ---------------------------------

    bool accepted = false;

    if (strcmp(topic, TOPIC_ENTRY_SET) == 0) {

        accepted = commandEntryBarrier(
            open,
            latestFreePlaces
        );

    }

    else if (strcmp(topic, TOPIC_EXIT_SET) == 0) {

        if (getBarrierMode() == MODE_MANUAL) {

            commandExitBarrier(open);

            accepted = true;
        }

    }

    else {

        Serial.println("ERROR: Unknown MQTT topic");

        return;
    }


    // ---------------------------------
    // Resultat
    // ---------------------------------

    if (accepted) {

        Serial.println("COMMAND ACCEPTED");

    }

    else {

        Serial.println("COMMAND REJECTED");
    }

    publishBarrierStatus();
}


// =====================================
// 8. INITIALISATION MQTT
// =====================================

void initMQTT() {

    Serial.println();

    Serial.println("===== MQTT INITIALIZATION =====");

    Serial.print("Broker: ");

    Serial.println(MQTT_SERVER);

    Serial.print("Port: ");

    Serial.println(MQTT_PORT);


    // Configuration serveur

    mqttClient.setServer(
        MQTT_SERVER,
        MQTT_PORT
    );

    // Callback

    mqttClient.setCallback(mqttCallback);

    // Buffer MQTT

    mqttClient.setBufferSize(1024);

    // Parametres de connexion

    mqttClient.setKeepAlive(30);

    mqttClient.setSocketTimeout(5);


    // Diagnostic DNS

    testBrokerConnection();
}


// =====================================
// 9. CONNEXION ET RECONNEXION MQTT
// =====================================

void maintainMQTT() {

    // ---------------------------------
    // Verification WiFi
    // ---------------------------------

    if (WiFi.status() != WL_CONNECTED) {

        return;
    }


    // ---------------------------------
    // Connexion deja active
    // ---------------------------------

    if (mqttClient.connected()) {

        mqttClient.loop();

        return;
    }


    // ---------------------------------
    // Reconnexion periodique
    // ---------------------------------

    static unsigned long lastAttempt = 0;

    if (millis() - lastAttempt < 5000) {

        return;
    }

    lastAttempt = millis();

    Serial.println();

    Serial.println("Connecting to MQTT...");


    // ---------------------------------
    // Connexion avec Last Will
    // ---------------------------------

    if (mqttClient.connect(

            MQTT_CLIENT_ID,

            TOPIC_AVAILABILITY,

            1,

            true,

            "offline"

        )) {

        Serial.println("MQTT CONNECTED!");


        // Disponibilite du systeme

        mqttClient.publish(

            TOPIC_AVAILABILITY,

            "online",

            true

        );


        // ---------------------------------
        // Souscriptions
        // ---------------------------------

        bool entrySubscribed =
            mqttClient.subscribe(TOPIC_ENTRY_SET);

        bool exitSubscribed =
            mqttClient.subscribe(TOPIC_EXIT_SET);

        bool modeSubscribed =
            mqttClient.subscribe(TOPIC_MODE);


        if (entrySubscribed &&
            exitSubscribed &&
            modeSubscribed) {

            Serial.println("MQTT SUBSCRIPTIONS ACTIVE");

        }

        else {

            Serial.println("WARNING: Subscription error");
        }


        // Publication initiale

        publishBarrierStatus();

    }

    else {

        Serial.print("MQTT ERROR: ");

        Serial.println(mqttClient.state());

    }
}


// =====================================
// 10. PUBLICATION DES DONNEES PARKING
// =====================================

void publishParkingData(

    int freePlaces,

    int occupiedPlaces,

    const bool occupied[NB_PLACES],

    const float distances[NB_CAPTEURS]

) {

    // Mise a jour du nombre de places libres

    latestFreePlaces = freePlaces;


    // Verification MQTT

    if (!mqttClient.connected()) {

        return;
    }


    // =================================
    // 10.1 DONNEES DU PARKING
    // =================================

    JsonDocument parkingDoc;

    parkingDoc["free_places"] = freePlaces;

    parkingDoc["occupied_places"] = occupiedPlaces;

    parkingDoc["total_places"] = NB_PLACES;


    JsonObject places =
        parkingDoc["places"].to<JsonObject>();


    for (int i = 0; i < NB_PLACES; i++) {

        char key[8];

        snprintf(
            key,
            sizeof(key),
            "P%d",
            i + 1
        );

        places[key] =
            occupied[i] ? "occupied" : "free";
    }


    // Serialisation JSON

    char parkingPayload[512];

    serializeJson(
        parkingDoc,
        parkingPayload,
        sizeof(parkingPayload)
    );


    // Publication

    bool parkingPublished = mqttClient.publish(

        TOPIC_STATUS,

        parkingPayload

    );


    if (!parkingPublished) {

        Serial.println("ERROR: Parking publication failed");
    }


    // =================================
    // 10.2 DONNEES DES CAPTEURS
    // =================================

    JsonDocument sensorDoc;

    JsonArray distancesArray =
        sensorDoc["distances"].to<JsonArray>();


    for (int i = 0; i < NB_CAPTEURS; i++) {

        distancesArray.add(distances[i]);

    }


    // Serialisation JSON

    char sensorPayload[512];

    serializeJson(
        sensorDoc,
        sensorPayload,
        sizeof(sensorPayload)
    );


    // Publication

    bool sensorsPublished = mqttClient.publish(

        TOPIC_SENSORS,

        sensorPayload

    );


    if (!sensorsPublished) {

        Serial.println("ERROR: Sensor publication failed");
    }


    // =================================
    // 10.3 ETAT DES BARRIERES
    // =================================

    publishBarrierStatus();


    // =================================
    // 10.4 RESULTAT
    // =================================

    if (parkingPublished && sensorsPublished) {

        Serial.println("MQTT DATA PUBLISHED");

    }

    else {

        Serial.println("MQTT PARTIAL PUBLICATION ERROR");

    }
}
