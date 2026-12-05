
#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

#include "pins.h"
#include "sensors/ultrasonic.h"
#include "barriers/servo.h"

// =====================================
// 1. LCD
// =====================================

LiquidCrystal_I2C lcd(0x27, 20, 4);

// =====================================
// 2. PARAMETRES DU PARKING
// =====================================

const float PARKING_THRESHOLD = 15.0;

bool occupied[NB_PLACES];

int freePlaces = 0;
int occupiedPlaces = 0;

// =====================================
// 3. GESTION DES SIX PLACES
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
// 4. AFFICHAGE LCD
// =====================================

void updateLCD() {

    lcd.setCursor(0, 0);
    lcd.print("SMART PARKING 2.0  ");

    lcd.setCursor(0, 1);
    lcd.print("FREE:");
    lcd.print(freePlaces);
    lcd.print("  OCC:");
    lcd.print(occupiedPlaces);
    lcd.print("       ");

    lcd.setCursor(0, 2);

    for (int i = 0; i < 3; i++) {

        lcd.print("P");
        lcd.print(i + 1);
        lcd.print(":");
        lcd.print(occupied[i] ? "O " : "F ");
    }

    lcd.print("      ");

    lcd.setCursor(0, 3);

    for (int i = 3; i < 6; i++) {

        lcd.print("P");
        lcd.print(i + 1);
        lcd.print(":");
        lcd.print(occupied[i] ? "O " : "F ");
    }

    lcd.print("      ");
}

// =====================================
// 5. AFFICHAGE SERIE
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
// 6. INITIALISATION
// =====================================

void setup() {

    Serial.begin(115200);

    // Initialisation des capteurs
    initUltrasonicSensors();

    // Initialisation I2C
    Wire.begin(21, 22);

    // Initialisation LCD
    lcd.init();
    lcd.backlight();

    lcd.setCursor(0, 0);
    lcd.print("SMART PARKING 2.0");

    lcd.setCursor(0, 1);
    lcd.print("SYSTEM STARTING");

    // Initialisation des barrieres
    initServos();

    delay(1500);

    lcd.clear();

    Serial.println("SYSTEM INITIALIZED");
}

// =====================================
// 7. BOUCLE PRINCIPALE
// =====================================

void loop() {

    // Lecture des huit capteurs
    readAllSensors();

    // Calcul des places disponibles
    updateParking();

    // Controle des barrieres
    controlBarriers(distances, freePlaces);

    // Actualisation du LCD
    updateLCD();

    // Affichage des informations
    printSerial();

    delay(300);
}
