
#ifndef SERVO_H
#define SERVO_H

#include <Arduino.h>
#include "pins.h"

// Modes de fonctionnement
enum BarrierMode {
    MODE_AUTO,
    MODE_MANUAL
};

// Initialisation
void initServos();

// Contrôle automatique
void controlBarriers(
    const float distances[NB_CAPTEURS],
    int freePlaces
);

// Gestion du mode
void setBarrierMode(BarrierMode mode);
BarrierMode getBarrierMode();

// Commandes distantes
bool commandEntryBarrier(bool open, int freePlaces);
void commandExitBarrier(bool open);

// Consultation de l'état
bool isEntryBarrierOpen();
bool isExitBarrierOpen();

#endif
