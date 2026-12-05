
#ifndef MQTT_CLIENT_H
#define MQTT_CLIENT_H

#include <Arduino.h>
#include "pins.h"

// Initialisation MQTT
void initMQTT();

// Connexion et traitement des messages
void maintainMQTT();

// Vérification connexion
bool isMQTTConnected();

// Publication des données du parking
void publishParkingData(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES],
    const float distances[NB_CAPTEURS]
);

// Publication des états des barrières
void publishBarrierStatus();

#endif
