"""Pont USB en lecture seule pour le firmware esp32-test fourni."""
import argparse
from itertools import count
import re
import time

def frames(lines):
    values = {}
    for line in lines:
        if line.strip() == '---':
            values.clear()
            continue
        match = re.fullmatch(r'S([1-6])\s*:\s*(?:(\d+(?:\.\d+)?)\s*cm\s*\|\s*([LO])|NO ECHO|HORS PLAGE)', line.strip())
        if not match:
            continue
        i=int(match[1])
        if i==1: values.clear()
        if i != len(values)+1:
            values.clear()
            continue
        cm=float(match[2]) if match[2] else 0
        values[i]=cm if 2<=cm<=400 else None
        if i==6:
            yield list(values.values())
            values.clear()

def record(db, distances):
    from app.services.mqtt_service import process_sensor_data,process_parking_data
    process_sensor_data(db,{'distances':distances})
    # Un cycle incomplet ne doit pas entrer dans les statistiques de capacité.
    if all(v is not None for v in distances[:4]):
        process_parking_data(db,{'places':{
          f'P{i+1}':('occupied' if v<15 else 'free') for i,v in enumerate(distances[:4])}})

if __name__=='__main__':
    import serial
    from app.database import SessionLocal
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--port',default='COM7')
    args=parser.parse_args()
    last=0
    try:
        with serial.Serial(args.port,115200,timeout=3) as port:
            print('Port ouvert. En attente des six lignes S1 à S6… Ctrl+C pour quitter.')
            for distances in frames(port.readline().decode('ascii','ignore') for _ in count()):
                if time.monotonic()-last<2:continue
                with SessionLocal.begin() as db:
                    record(db,distances)
                last=time.monotonic()
                print('  '.join(f'S{i+1} {v} cm' if v else f'S{i+1} sans mesure' for i,v in enumerate(distances)),flush=True)
    except serial.SerialException:
        raise SystemExit('Port indisponible. Vérifiez le numéro COM et fermez le moniteur série PlatformIO.')
    except KeyboardInterrupt:
        print('Lecture arrêtée.')
