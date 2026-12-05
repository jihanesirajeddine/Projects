
#include "mqtt_client.h"

#include <WiFi.h>
#include <PubSubClient.h>
#include <stdio.h>
#include <string.h>

// =====================================
// 1. CONFIGURATION BROKER
// =====================================

// true  : simulation Wokwi
// false : ESP32 physique + Docker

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

// =====================================
// 3. CLIENT MQTT
// =====================================

WiFiClient wifiClient;

PubSubClient mqttClient(wifiClient);

// =====================================
// 4. INITIALISATION
// =====================================

void initMQTT() {

    mqttClient.setServer(MQTT_SERVER, MQTT_PORT);

    mqttClient.setBufferSize(1024);

    Serial.println();
    Serial.println("===== MQTT INITIALIZATION =====");

    Serial.print("Broker: ");
    Serial.println(MQTT_SERVER);

    Serial.print("Port: ");
    Serial.println(MQTT_PORT);
}

// =====================================
// 5. VERIFICATION
// =====================================

bool isMQTTConnected() {

    return mqttClient.connected();
}

// =====================================
// 6. CONNEXION AU BROKER
// =====================================


void maintainMQTT() {

    if (WiFi.status() != WL_CONNECTED) {
        return;
    }

    // Traitement MQTT lorsque connecté
    if (mqttClient.connected()) {
        mqttClient.loop();
        return;
    }

    // Attendre 5 secondes entre les tentatives
    static unsigned long lastAttempt = 0;

    if (millis() - lastAttempt < 5000) {
        return;
    }

    lastAttempt = millis();

    Serial.println("MQTT disconnected!");
    Serial.println("Connecting to broker...");

    if (mqttClient.connect(
            MQTT_CLIENT_ID,
            TOPIC_AVAILABILITY,
            1,
            true,
            "offline"
        )) {

        Serial.println("MQTT connected!");

        mqttClient.publish(
            TOPIC_AVAILABILITY,
            "online",
            true
        );

    } else {

        Serial.print("MQTT connection failed. State: ");
        Serial.println(mqttClient.state());
    }
}


// =====================================
// 7. PUBLICATION DES DONNEES
// =====================================

void publishParkingData(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES],
    const float distances[NB_CAPTEURS]
) {

    if (!mqttClient.connected()) {
        return;
    }

    char payload[1024];

    char parking[256] = {0};

    // Construction des places
    for (int i = 0; i < NB_PLACES; i++) {

        char item[32];

        snprintf(
            item,
            sizeof(item),
            "%s\"P%d\":\"%s\"",
            i == 0 ? "" : ",",
            i + 1,
            occupied[i] ? "occupied" : "free"
        );

        strncat(
            parking,
            item,
            sizeof(parking) - strlen(parking) - 1
        );
    }

    // Construction du JSON
    snprintf(
        payload,
        sizeof(payload),
        "{"
        "\"free_places\":%d,"
        "\"occupied_places\":%d,"
        "\"total_places\":%d,"
        "\"places\":{%s}"
        "}",
        freePlaces,
        occupiedPlaces,
        NB_PLACES,
        parking
    );

    mqttClient.publish(
        TOPIC_STATUS,
        payload
    );

    // Publication des distances
    char sensorPayload[512] = {0};

    for (int i = 0; i < NB_CAPTEURS; i++) {

        char item[48];

        snprintf(
            item,
            sizeof(item),
            "%s%.2f",
            i == 0 ? "" : ",",
            distances[i]
        );

        strncat(
            sensorPayload,
            item,
            sizeof(sensorPayload) -
                strlen(sensorPayload) - 1
        );
    }

    char sensorJSON[600];

    snprintf(
        sensorJSON,
        sizeof(sensorJSON),
        "{\"distances\":[%s]}",
        sensorPayload
    );

    mqttClient.publish(
        TOPIC_SENSORS,
        sensorJSON
    );

    Serial.println("MQTT DATA PUBLISHED");
}
