
#include "wifi.h"
#include <WiFi.h>

// =====================================
// 1. CONFIGURATION WIFI
// =====================================

const char* WIFI_SSID = "Wokwi-GUEST";
const char* WIFI_PASSWORD = "";

// Intervalle entre les tentatives
static constexpr unsigned long WIFI_RECONNECT_INTERVAL = 5000;

// =====================================
// 2. INITIALISATION WIFI
// =====================================

void initWiFi() {

    Serial.println();
    Serial.println("===== WIFI INITIALIZATION =====");

    WiFi.mode(WIFI_STA);

    WiFi.setAutoReconnect(true);

    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

    Serial.print("Connecting to WiFi");

    unsigned long startAttempt = millis();

    while (WiFi.status() != WL_CONNECTED &&
           millis() - startAttempt < 15000) {

        Serial.print(".");
        delay(500);
    }

    if (WiFi.status() == WL_CONNECTED) {

        Serial.println();
        Serial.println("WiFi connected!");

        Serial.print("IP Address: ");
        Serial.println(WiFi.localIP());

        Serial.print("Signal strength: ");
        Serial.print(WiFi.RSSI());
        Serial.println(" dBm");
    }
    else {

        Serial.println();
        Serial.println("WiFi connection failed!");
    }
}

// =====================================
// 3. VERIFICATION WIFI
// =====================================

bool isWiFiConnected() {

    return WiFi.status() == WL_CONNECTED;
}

// =====================================
// 4. MAINTENANCE WIFI
// =====================================

void maintainWiFiConnection() {

    static unsigned long lastReconnectAttempt = 0;

    // WiFi deja connecte
    if (isWiFiConnected()) {
        return;
    }

    // Eviter les tentatives repetitives
    if (millis() - lastReconnectAttempt <
        WIFI_RECONNECT_INTERVAL) {

        return;
    }

    lastReconnectAttempt = millis();

    Serial.println("WiFi disconnected!");
    Serial.println("Reconnecting to WiFi...");

    // Lancer une nouvelle tentative
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
}
