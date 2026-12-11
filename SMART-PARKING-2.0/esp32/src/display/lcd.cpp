#include "lcd.h"
#include <Wire.h>
#include <LiquidCrystal_I2C.h>

// =====================================
// 1. CONFIGURATION LCD
// =====================================

LiquidCrystal_I2C lcd(0x27, 20, 4);

// =====================================
// 2. INITIALISATION
// =====================================

void initLCD() {

    Wire.begin(21, 22);

    lcd.init();
    lcd.backlight();
}

// =====================================
// 3. MESSAGE DE DEMARRAGE
// =====================================

void showStartupMessage() {

    lcd.clear();

    lcd.setCursor(0, 0);
    lcd.print("SMART PARKING 2.0");

    lcd.setCursor(0, 1);
    lcd.print("SYSTEM STARTING");
}

// =====================================
// 4. EFFACEMENT LCD
// =====================================

void clearLCD() {

    lcd.clear();
}

// =====================================
// 5. AFFICHAGE DU PARKING
// =====================================

void updateLCD(
    int freePlaces,
    int occupiedPlaces,
    const bool occupied[NB_PLACES]
) {

    // Ligne 1 : titre
    lcd.setCursor(0, 0);
    lcd.print("SMART PARKING 2.0 ");

    // Ligne 2 : disponibilite
    lcd.setCursor(0, 1);
    lcd.print("                    ");
    lcd.setCursor(0, 1);

    if (freePlaces == 0) {

        lcd.print("PARKING FULL!");

    } else {

        lcd.print("FREE:");
        lcd.print(freePlaces);
        lcd.print(" OCC:");
        lcd.print(occupiedPlaces);
    }

    // Ligne 3 : P1 et P2
    lcd.setCursor(0, 2);
    lcd.print("                    ");
    lcd.setCursor(0, 2);

    if (NB_PLACES > 0) {
        lcd.print("P1:");
        lcd.print(occupied[0] ? "O" : "F");
    }

    lcd.print("   ");

    if (NB_PLACES > 1) {
        lcd.print("P2:");
        lcd.print(occupied[1] ? "O" : "F");
    }

    // Ligne 4 : P3 et P4
    lcd.setCursor(0, 3);
    lcd.print("                    ");
    lcd.setCursor(0, 3);

    if (NB_PLACES > 2) {
        lcd.print("P3:");
        lcd.print(occupied[2] ? "O" : "F");
    }

    lcd.print("   ");

    if (NB_PLACES > 3) {
        lcd.print("P4:");
        lcd.print(occupied[3] ? "O" : "F");
    }
}