"""Comparer les sorties arrondies du serveur aux prédictions XGBoost exportées."""
from pathlib import Path
from datetime import datetime
import csv
import os
os.chdir(Path(__file__).resolve().parent)
from app.forecasting import synthetic

cache = {}
count = 0
with open('../ai_simulation/previsions.csv', encoding='utf-8-sig') as f:
    for row in csv.DictReader(f):
        ts = int(datetime.fromisoformat(row['local']).timestamp()*1000)
        if ts not in cache:
            cache[ts] = synthetic(ts)
        if cache[ts][int(row['place'][1:])-1] != round(float(row['score'])*100):
            raise SystemExit(f"Écart {row['local']} {row['place']}")
        count += 1
if count != 37960:
    raise SystemExit('Fichier de référence incomplet')
print(count,'scores synthétiques identiques après arrondi.')
