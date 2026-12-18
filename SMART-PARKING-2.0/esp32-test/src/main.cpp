#include <Arduino.h>
#include <Wire.h>
#include <LiquidCrystal_I2C.h>
#include <ESP32Servo.h>

// ==========================================
// SMART PARKING 2.0
// TEST COMPLET DU MATERIEL
// ==========================================

// Configuration des six capteurs

const int trig[] = {13, 14, 16, 17, 23, 25};

const int echoPin[] = {34, 35, 36, 39, 27, 26};

// Configuration LCD

LiquidCrystal_I2C lcd(0x27, 20, 4);

bool screen = false;

// Configuration servomoteur

Servo motor;

// ==========================================
// TEST DES SERVOMOTEURS
// ==========================================

void testServo(int pin) {

    motor.setPeriodHertz(50);

    motor.attach(pin, 1000, 2000);

    if (!motor.attached()) {

        Serial.println("Erreur PWM");
        return;
    }

    Serial.printf("Test D%d\n", pin);

    // Position initiale

    motor.write(90);
    delay(800);

    // Petit mouvement

    motor.write(120);
    delay(800);

    // Retour au centre

    motor.write(90);
    delay(800);

    motor.detach();

    pinMode(pin, INPUT);
}

// ==========================================
// INITIALISATION
// ==========================================

void setup() {

    Serial.begin(115200);

    // Initialisation des six capteurs

    for (int i = 0; i < 6; i++) {

        pinMode(trig[i], OUTPUT);

        digitalWrite(trig[i], LOW);

        pinMode(echoPin[i], INPUT);
    }

    // Initialisation I2C

    Wire.begin(21, 22);

    Wire.beginTransmission(0x27);

    screen = Wire.endTransmission() == 0;

    if (screen) {

        lcd.init();

        lcd.backlight();

        lcd.clear();

        lcd.print("SMART PARKING 2.0");
    }

    Serial.println(screen ? "LCD OK" : "LCD absent");
}

// ==========================================
// BOUCLE PRINCIPALE
// ==========================================

void loop() {

    // Commandes manuelles des servomoteurs

    if (Serial.available()) {

        int cmd = Serial.read();

        if (cmd == 'e') {
            testServo(4);
        }

        if (cmd == 's') {
            testServo(5);
        }
    }

    // Etat des capteurs

    char state[6];

    int freeCount = 0;

    Serial.println("---");

    // Lecture des six capteurs

    for (int i = 0; i < 6; i++) {

        digitalWrite(trig[i], HIGH);

        delayMicroseconds(10);

        digitalWrite(trig[i], LOW);

        unsigned long us = pulseIn(
            echoPin[i],
            HIGH,
            30000UL
        );

        float cm = us * 0.01715f;

        Serial.printf("S%d : ", i + 1);

        // Verification de la mesure

        if (cm < 2 || cm > 400) {

            state[i] = '?';

            Serial.println(
                us == 0
                ? "NO ECHO"
                : "HORS PLAGE"
            );

        } else {

            // 15 cm pour les places
            // 20 cm pour les barrieres

            bool detected = cm < (i < 4 ? 15 : 20);

            state[i] = detected ? 'O' : 'L';

            if (i < 4 && !detected) {
                freeCount++;
            }

            Serial.printf(
                "%.1f cm | %c\n",
                cm,
                state[i]
            );
        }

        // Eviter les interferences entre capteurs

        delay(65);
    }

    // ======================================
    // AFFICHAGE LCD
    // ======================================

    if (screen) {

        char line[21];

        snprintf(
            line,
            sizeof(line),
            "P1:%c P2:%c P3:%c P4:%c",
            state[0],
            state[1],
            state[2],
            state[3]
        );

        lcd.setCursor(0, 1);

        lcd.print(line);

        snprintf(
            line,
            sizeof(line),
            "Entree:%c Sortie:%c",
            state[4],
            state[5]
        );

        lcd.setCursor(0, 2);

        lcd.print(line);

        lcd.setCursor(0, 3);

        lcd.print("Libres : ");

        lcd.print(freeCount);
    }

    delay(300);
}