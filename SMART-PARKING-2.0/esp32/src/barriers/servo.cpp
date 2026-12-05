
#include "servo.h"
#include <ESP32Servo.h>

// =====================================
// 1. SERVOMOTEURS
// =====================================

Servo servoEntry;
Servo servoExit;

// =====================================
// 2. CONFIGURATION
// =====================================

const int SERVO_ENTRY = 4;
const int SERVO_EXIT = 5;

const int CLOSED = 0;
const int OPEN = 90;

const float GATE_THRESHOLD = 20.0;

// =====================================
// 3. INITIALISATION
// =====================================

void initServos() {

    servoEntry.setPeriodHertz(50);
    servoExit.setPeriodHertz(50);

    servoEntry.attach(SERVO_ENTRY, 500, 2400);
    servoExit.attach(SERVO_EXIT, 500, 2400);

    servoEntry.write(CLOSED);
    servoExit.write(CLOSED);
}

// =====================================
// 4. CONTROLE DES BARRIERES
// =====================================

void controlBarriers(
    const float distances[NB_CAPTEURS],
    int freePlaces
) {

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
