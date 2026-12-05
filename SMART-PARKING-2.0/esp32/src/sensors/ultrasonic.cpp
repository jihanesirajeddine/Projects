
#include "ultrasonic.h"

// GPIO configuration
const uint8_t trigPins[NB_CAPTEURS] = {
    13, 14, 16, 17, 18, 19, 23, 25
};

const uint8_t echoPins[NB_CAPTEURS] = {
    34, 35, 36, 39, 32, 33, 27, 26
};

// Distance measurements
float distances[NB_CAPTEURS];

// Initialize sensors
void initUltrasonicSensors() {

    for (int i = 0; i < NB_CAPTEURS; i++) {

        pinMode(trigPins[i], OUTPUT);
        pinMode(echoPins[i], INPUT);

        digitalWrite(trigPins[i], LOW);
    }
}

// Measure distance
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

// Read all eight sensors
void readAllSensors() {

    for (int i = 0; i < NB_CAPTEURS; i++) {

        distances[i] = measureDistance(
            trigPins[i],
            echoPins[i]
        );

        delay(60);
    }
}
