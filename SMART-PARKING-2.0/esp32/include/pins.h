
#ifndef PINS_H
#define PINS_H

#include <Arduino.h>

constexpr uint8_t NB_CAPTEURS = 8;
constexpr uint8_t NB_PLACES = 6;

extern const uint8_t trigPins[NB_CAPTEURS];
extern const uint8_t echoPins[NB_CAPTEURS];

#endif
