"""Depuis Liaison, lancer python verifier_mqtt.py dans le venv du backend."""
import os, sys
from pathlib import Path
backend = next(x/'backend' for x in Path(__file__).resolve().parents if (x/'backend'/'app').is_dir())
os.chdir(backend)
sys.path.insert(0,str(backend))
from app.database import engine
from sqlalchemy import text
with engine.connect() as db:
    db.execute(text('SET TRANSACTION READ ONLY'))
    for suffix in ('sensors/all','parking/status','barriers/status'):
        row=db.execute(text('SELECT extract(epoch from (now()-received_at)),payload FROM mqtt_messages WHERE topic=:topic ORDER BY id DESC LIMIT 1'),{'topic':'smartparking2/demo/'+suffix}).first()
        if not row:
            print(suffix, 'aucun message')
            continue
        age,payload=row
        print(suffix, 'RECENT' if 0<=age<15 else 'ANCIEN', round(age,1),'s')
        if isinstance(payload,dict):
            print({k:payload[k] for k in ('distances','states','places','entry','exit','mode') if k in payload})
            if suffix=='sensors/all' and 0<=age<15:
                if not all(isinstance(payload.get(k),list) and len(payload[k])==6 for k in ('states','distances')):
                    print('Format ancien ou incomplet. Comparaison impossible.')
                    continue
                for i,(cm,state) in enumerate(zip(payload.get('distances',[])[:4],payload.get('states',[])[:4]),1):
                    app='?' if not isinstance(cm,(int,float)) or not 2<=cm<=400 else 'O' if cm<15 else 'L'
                    print(f'P{i} : {cm} cm | ESP32 {state} | calcul apps 2.9 {app}', 'ECART' if state!=app else 'OK')
    print("Dernieres mesures en base")
    for row in db.execute(text('SELECT DISTINCT ON (sensor_number) sensor_number,distance_cm,detected,measured_at FROM sensor_readings WHERE sensor_number BETWEEN 1 AND 6 ORDER BY sensor_number, measured_at DESC,id DESC')):
        print(*row)
