"""Lecture seule, sans affichage des identifiants."""
import json
from urllib.request import urlopen
from sqlalchemy import text
from app.database import engine
try:
    with urlopen('http://127.0.0.1:8000/openapi.json',timeout=4) as r:
        doc=json.load(r)
    print('API active',doc.get('info',{}).get('version'))
    for path in ['/api/v1/ai/week','/mobile/recommendations/{ts}']:
        print(path,'OK' if 'get' in doc['paths'].get(path,{}) else 'ABSENTE')
except (OSError,ValueError,KeyError):
    print('API absente ou documentation inaccessible sur le port 8000.')
print('Base configuree dans ce dossier, 4 places, derniere mesure et 20 derniers releves')
with engine.connect() as db:
    db.execute(text("SET TRANSACTION READ ONLY"))
    for i in range(1,5):
        rows=db.execute(text("""SELECT distance_cm,extract(epoch from now()-measured_at)
        FROM sensor_readings WHERE sensor_number=:i ORDER BY measured_at DESC,id DESC LIMIT 20"""),dict(i=i)).all()
        if not rows:
            print('P'+str(i),'Aucune mesure')
            continue
        v,age=rows[0]
        good=sum(x is not None and 2<=x<=400 for x,_ in rows)
        status=('horloge a verifier' if age<0 else 'ancienne mesure' if age>=15 else
                'sans echo' if not v else 'hors plage' if not 2<=v<=400 else
                'occupee' if v<15 else 'libre')
        print(f'P{i}  {v} cm  age {age:.1f} s  {status}  valides {good}/{len(rows)}')
