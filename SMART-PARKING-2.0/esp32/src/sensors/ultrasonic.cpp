
#include "ultrasonic.h"

// =====================================
// 1. GPIO CONFIGURATION
// =====================================

// 4 capteurs pour les places
// 1 capteur pour l'entree
// 1 capteur pour la sortie

const uint8_t trigPins[NB_CAPTEURS] = {
    13,  // P1
    14,  // P2
    16,  // P3
    17,  // P4
    23,  // Entry barrier
    25   // Exit barrier
};

const uint8_t echoPins[NB_CAPTEURS] = {
    34,  // P1
    35,  // P2
    36,  // P3
    39,  // P4
    27,  // Entry barrier
    26   // Exit barrier
};

// =====================================
// 2. DISTANCE MEASUREMENTS
// =====================================

float distances[NB_CAPTEURS];

// =====================================
// 3. INITIALIZE SENSORS
// =====================================

void initUltrasonicSensors() {

    for (int i = 0; i < NB_CAPTEURS; i++) {

        pinMode(trigPins[i], OUTPUT);
        pinMode(echoPins[i], INPUT);

        digitalWrite(trigPins[i], LOW);
    }
}

// =====================================
// 4. MEASURE DISTANCE
// =====================================

float measureDistance(uint8_t trig, uint8_t echo) {

    digitalWrite(trig, LOW);
    delayMicroseconds(3);

    digitalWrite(trig, HIGH);
    delayMicroseconds(10);
    digitalWrite(trig, LOW);

    unsigned long duration =
        pulseIn(echo, HIGH, 30000);

    if (duration == 0) {
        return -1;
    }

    return (duration * 0.0343) / 2.0;
}

// =====================================
// 5. READ ALL SIX SENSORS
// =====================================

void readAllSensors() {

    for (int i = 0; i < NB_CAPTEURS; i++) {

        distances[i] = measureDistance(
            trigPins[i],
            echoPins[i]
        );

        delay(60);
    }
}
