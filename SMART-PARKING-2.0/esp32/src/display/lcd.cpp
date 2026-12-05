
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
    lcd.print("SMART PARKING 2.0  ");

    // Ligne 2 : message selon disponibilite
    lcd.setCursor(0, 1);

    if (freePlaces == 0) {

        lcd.print("  PARKING FULL!    ");

    }
    else {

        lcd.print("FREE:");
        lcd.print(freePlaces);

        lcd.print(" OCC:");
        lcd.print(occupiedPlaces);

        lcd.print("       ");
    }

    // Ligne 3 : places 1, 2 et 3
    lcd.setCursor(0, 2);

    for (int i = 0; i < 3; i++) {

        lcd.print("P");
        lcd.print(i + 1);
        lcd.print(":");
        lcd.print(occupied[i] ? "O " : "F ");
    }

    lcd.print("      ");

    // Ligne 4 : places 4, 5 et 6
    lcd.setCursor(0, 3);

    for (int i = 3; i < 6; i++) {

        lcd.print("P");
        lcd.print(i + 1);
        lcd.print(":");
        lcd.print(occupied[i] ? "O " : "F ");
    }

    lcd.print("      ");
}
