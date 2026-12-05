
#include <Arduino.h>

#include "pins.h"
#include "sensors/ultrasonic.h"
#include "barriers/servo.h"
#include "display/lcd.h"
#include "communication/wifi.h"
#include "communication/mqtt_client.h"

// =====================================
// 1. PARAMETRES DU PARKING
// =====================================

const float PARKING_THRESHOLD = 15.0;

bool occupied[NB_PLACES];

int freePlaces = 0;
int occupiedPlaces = 0;

// =====================================
// 2. GESTION DES SIX PLACES
// =====================================

void updateParking() {

    freePlaces = 0;
    occupiedPlaces = 0;

    for (int i = 0; i < NB_PLACES; i++) {

        occupied[i] =
            distances[i] > 0 &&
            distances[i] < PARKING_THRESHOLD;

        if (occupied[i]) {
            occupiedPlaces++;
        }
        else {
            freePlaces++;
        }
    }
}

// =====================================
// 3. AFFICHAGE SERIE
// =====================================

void printSerial() {

    Serial.println("\n===== SMART PARKING =====");

    for (int i = 0; i < NB_CAPTEURS; i++) {

        Serial.print("Sensor ");
        Serial.print(i + 1);
        Serial.print(" : ");

        if (distances[i] < 0) {
            Serial.println("NO ECHO");
        }
        else {
            Serial.print(distances[i]);
            Serial.println(" cm");
        }
    }

    Serial.print("FREE: ");
    Serial.println(freePlaces);

    Serial.print("OCCUPIED: ");
    Serial.println(occupiedPlaces);
}

// =====================================
// 4. INITIALISATION
// =====================================

void setup() {

    Serial.begin(115200);

    // Initialisation des capteurs
    initUltrasonicSensors();

    // Initialisation LCD
    initLCD();

    showStartupMessage();

    // Initialisation des barrieres
    initServos();

    delay(1500);

    clearLCD();

    Serial.println("SYSTEM INITIALIZED");

    // Initialisation WiFi
    initWiFi();

    // Initialisation MQTT
    initMQTT();
}

// =====================================
// 5. BOUCLE PRINCIPALE
// =====================================


void loop() {

    // 1. Maintenir la connexion Wi-Fi
    maintainWiFiConnection();

    // 2. Maintenir la connexion MQTT
    maintainMQTT();

    // 3. Lecture des capteurs
    readAllSensors();

    // 4. Calcul des places
    updateParking();

    // 5. Controle des barrieres
    controlBarriers(distances, freePlaces);

    // 6. Actualisation LCD
    updateLCD(
        freePlaces,
        occupiedPlaces,
        occupied
    );

    // 7. Publication MQTT toutes les 2 secondes
    static unsigned long lastPublish = 0;

    if (millis() - lastPublish >= 2000) {

        lastPublish = millis();

        publishParkingData(
            freePlaces,
            occupiedPlaces,
            occupied,
            distances
        );
    }

    // 8. Affichage serie
    printSerial();

    delay(300);
}