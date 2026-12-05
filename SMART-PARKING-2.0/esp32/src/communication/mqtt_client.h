
#ifndef MQTT_CLIENT_H
#define MQTT_CLIENT_H

#include <Arduino.h>
#include "pins.h"

// Initialisation du client MQTT
void initMQTT();

// Connexion et reconnexion au broker
void maintainMQTT();

// Publication des informations du parking
void publishParkingData(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES],
    const float distances[NB_CAPTEURS]
);

bool isMQTTConnected();

#endif
