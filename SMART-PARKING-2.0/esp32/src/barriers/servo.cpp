
#include "servo.h"
#include <ESP32Servo.h>

// =====================================
// 1. SERVOMOTEURS
// =====================================

static Servo servoEntry;
static Servo servoExit;

// =====================================
// 2. CONFIGURATION
// =====================================

static constexpr uint8_t SERVO_ENTRY = 4;
static constexpr uint8_t SERVO_EXIT = 5;

static constexpr int CLOSED = 0;
static constexpr int OPEN = 90;

static constexpr float GATE_THRESHOLD = 20.0;

// Durée maximale d'une commande distante
static constexpr unsigned long MANUAL_TIMEOUT = 10000;

// =====================================
// 3. ETAT DU SYSTEME
// =====================================

static BarrierMode currentMode = MODE_AUTO;

static bool entryOpen = false;
static bool exitOpen = false;

static unsigned long entryCommandTime = 0;
static unsigned long exitCommandTime = 0;

static bool entryCommandActive = false;
static bool exitCommandActive = false;

// =====================================
// 4. CONTROLE PHYSIQUE
// =====================================

static void setEntryServo(bool open) {

    if (entryOpen == open) return;

    entryOpen = open;

    servoEntry.write(open ? OPEN : CLOSED);

    Serial.print("ENTRY BARRIER: ");
    Serial.println(open ? "OPEN" : "CLOSED");
}

static void setExitServo(bool open) {

    if (exitOpen == open) return;

    exitOpen = open;

    servoExit.write(open ? OPEN : CLOSED);

    Serial.print("EXIT BARRIER: ");
    Serial.println(open ? "OPEN" : "CLOSED");
}

// =====================================
// 5. INITIALISATION
// =====================================

void initServos() {

    servoEntry.setPeriodHertz(50);
    servoExit.setPeriodHertz(50);

    servoEntry.attach(SERVO_ENTRY, 500, 2400);
    servoExit.attach(SERVO_EXIT, 500, 2400);

    entryOpen = false;
    exitOpen = false;

    servoEntry.write(CLOSED);
    servoExit.write(CLOSED);

    currentMode = MODE_AUTO;

    entryCommandActive = false;
    exitCommandActive = false;

    Serial.println("SERVOS INITIALIZED");
}

// =====================================
// 6. GESTION DU MODE
// =====================================

void setBarrierMode(BarrierMode mode) {

    currentMode = mode;

    // Réinitialiser les commandes précédentes
    entryCommandActive = false;
    exitCommandActive = false;

    if (mode == MODE_AUTO) {

        Serial.println("BARRIER MODE: AUTO");

    } else {

        Serial.println("BARRIER MODE: MANUAL");

        // Sécurité : fermeture lors du changement de mode
        setEntryServo(false);
        setExitServo(false);
    }
}

BarrierMode getBarrierMode() {
    return currentMode;
}

// =====================================
// 7. COMMANDE DISTANTE ENTREE
// =====================================

bool commandEntryBarrier(bool open, int freePlaces) {

    if (currentMode != MODE_MANUAL) {
        return false;
    }

    // Interdire l'entrée si parking complet
    if (open && freePlaces <= 0) {

        Serial.println("ENTRY DENIED: PARKING FULL");

        setEntryServo(false);

        return false;
    }

    entryCommandActive = open;
    entryCommandTime = millis();

    setEntryServo(open);

    return true;
}

// =====================================
// 8. COMMANDE DISTANTE SORTIE
// =====================================

void commandExitBarrier(bool open) {

    if (currentMode != MODE_MANUAL) {
        return;
    }

    exitCommandActive = open;
    exitCommandTime = millis();

    setExitServo(open);
}

// =====================================
// 9. ETAT DES BARRIERES
// =====================================

bool isEntryBarrierOpen() {
    return entryOpen;
}

bool isExitBarrierOpen() {
    return exitOpen;
}

// =====================================
// 10. CONTROLE AUTOMATIQUE
// =====================================

void controlBarriers(
    const float distances[NB_CAPTEURS],
    int freePlaces
) {

    // Mode automatique
    if (currentMode == MODE_AUTO) {

        bool carAtEntry =
            distances[6] > 0 &&
            distances[6] < GATE_THRESHOLD;

        bool carAtExit =
            distances[7] > 0 &&
            distances[7] < GATE_THRESHOLD;

        setEntryServo(carAtEntry && freePlaces > 0);

        setExitServo(carAtExit);

        return;
    }

    // Mode manuel : expiration des commandes

    unsigned long now = millis();

    if (entryCommandActive &&
        now - entryCommandTime >= MANUAL_TIMEOUT) {

        entryCommandActive = false;
        setEntryServo(false);

        Serial.println("ENTRY COMMAND EXPIRED");
    }

    if (exitCommandActive &&
        now - exitCommandTime >= MANUAL_TIMEOUT) {

        exitCommandActive = false;
        setExitServo(false);

        Serial.println("EXIT COMMAND EXPIRED");
    }
}
