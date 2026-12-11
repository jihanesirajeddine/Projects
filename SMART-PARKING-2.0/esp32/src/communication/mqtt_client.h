
#ifndef MQTT_CLIENT_H
#define MQTT_CLIENT_H

#include <Arduino.h>
#include "pins.h"

// Initialisation
void initMQTT();

// Connexion et reconnexion
void maintainMQTT();

// Etat de connexion
bool isMQTTConnected();

// Publication des barrieres
void publishBarrierStatus();

// Publication des donnees
void publishParkingData(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES],
    const float distances[NB_CAPTEURS]
);

#endif
