
#ifndef LCD_H
#define LCD_H

#include <Arduino.h>
#include "pins.h"

// Initialisation de l'ecran LCD
void initLCD();

// Affichage du message de demarrage
void showStartupMessage();

// Effacement de l'ecran
void clearLCD();

// Actualisation des informations du parking
void updateLCD(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES]
);

#endif
