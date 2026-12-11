
#ifndef PINS_H
#define PINS_H

#include <Arduino.h>

// =====================================
// CONFIGURATION SMART PARKING 2.0
// =====================================

// Nombre de places de parking
constexpr uint8_t NB_PLACES = 4;

// Nombre de capteurs
// Valeur temporaire : les tableaux de ultrasonic.cpp
// contiennent encore 8 broches.
// Nous passerons à 6 lors de leur adaptation.
constexpr uint8_t NB_CAPTEURS = 8;

// =====================================
// DECLARATION DES BROCHES
// =====================================

extern const uint8_t trigPins[NB_CAPTEURS];
extern const uint8_t echoPins[NB_CAPTEURS];

#endif
