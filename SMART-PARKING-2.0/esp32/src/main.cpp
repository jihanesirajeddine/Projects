#include <Arduino.h>

void setup() {
    Serial.begin(115200);
    delay(1000);

    Serial.println();
    Serial.println("================================");
    Serial.println("     SMART PARKING 2.0");
    Serial.println("     ESP32 INITIALIZATION");
    Serial.println("================================");

    Serial.println("ESP32 is ready!");
}

void loop() {
    Serial.println("SMART PARKING SYSTEM RUNNING");

    delay(2000);
}
