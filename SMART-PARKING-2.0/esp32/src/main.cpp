
#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <ESP32Servo.h>

#include "pins.h"
#include "sensors/ultrasonic.h"

// =====================================
// 1. LCD
// =====================================

LiquidCrystal_I2C lcd(0x27, 20, 4);

// =====================================
// 2. SERVOMOTEURS
// =====================================

Servo servoEntry;
Servo servoExit;

const int SERVO_ENTRY = 4;
const int SERVO_EXIT = 5;

const int CLOSED = 0;
const int OPEN = 90;

// =====================================
// 3. PARAMETRES
// =====================================

const float PARKING_THRESHOLD = 15.0;
const float GATE_THRESHOLD = 20.0;

bool occupied[NB_PLACES];

int freePlaces = 0;
int occupiedPlaces = 0;

// =====================================
// 4. GESTION DES SIX PLACES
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
// 5. CONTROLE DES BARRIERES
// =====================================

void controlBarriers() {

    bool carAtEntry =
        distances[6] > 0 &&
        distances[6] < GATE_THRESHOLD;

    bool carAtExit =
        distances[7] > 0 &&
        distances[7] < GATE_THRESHOLD;

    // Barriere entree
    if (carAtEntry && freePlaces > 0) {
        servoEntry.write(OPEN);
    }
    else {
        servoEntry.write(CLOSED);
    }

    // Barriere sortie
    if (carAtExit) {
        servoExit.write(OPEN);
    }
    else {
        servoExit.write(CLOSED);
    }
}

// =====================================
// 6. AFFICHAGE LCD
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
// 7. AFFICHAGE SERIE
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
// 8. INITIALISATION
// =====================================

void setup() {

    Serial.begin(115200);

    // Initialisation des 8 capteurs HC-SR04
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

    // Initialisation servomoteurs
    servoEntry.setPeriodHertz(50);
    servoExit.setPeriodHertz(50);

    servoEntry.attach(SERVO_ENTRY, 500, 2400);
    servoExit.attach(SERVO_EXIT, 500, 2400);

    servoEntry.write(CLOSED);
    servoExit.write(CLOSED);

    delay(1500);

    lcd.clear();

    Serial.println("SYSTEM INITIALIZED");
}

// =====================================
// 9. BOUCLE PRINCIPALE
// =====================================

void loop() {

    // Lecture des 8 capteurs
    readAllSensors();

    // Mise a jour des places
    updateParking();

    // Controle des barrieres
    controlBarriers();

    // Affichage LCD
    updateLCD();

    // Affichage moniteur serie
    printSerial();

    delay(300);
}
