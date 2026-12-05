
#ifndef SERVO_H
#define SERVO_H

#include <Arduino.h>
#include "pins.h"

// Initialisation des deux servomoteurs
void initServos();

// Gestion des barrieres d'entree et de sortie
void controlBarriers(
    const float distances[NB_CAPTEURS],
    int freePlaces
);

#endif
