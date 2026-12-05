
#ifndef ULTRASONIC_H
#define ULTRASONIC_H

#include <Arduino.h>
#include "pins.h"

extern float distances[NB_CAPTEURS];

void initUltrasonicSensors();

float measureDistance(uint8_t trig, uint8_t echo);

void readAllSensors();

#endif
