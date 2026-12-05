
#ifndef WIFI_H
#define WIFI_H

#include <Arduino.h>

// Initialisation de la connexion Wi-Fi
void initWiFi();

// Vérification de la connexion
bool isWiFiConnected();

// Surveillance de la connexion
void maintainWiFiConnection();

#endif
