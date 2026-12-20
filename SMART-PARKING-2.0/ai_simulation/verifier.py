import pandas as pd
from fastapi.testclient import TestClient
from api_demo import app,root
import json
import numpy as np
from predict import features,prob
import xgboost as xgb
from simulation import TZ
from datetime import datetime
s=pd.read_csv(root/'parking_simule.csv')
assert len(s)==37960 and s.place.nunique()==4 and s.source.eq('simulation').all()
assert (s.groupby('timestamp_ms').size()==4).all()
assert not s.duplicated(['timestamp_ms','place']).any()
assert s.free.eq(1).equals(s.etat_capteur.eq('libre')|((s.etat_capteur=='inconnu') & s.free.eq(1)))
assert s.reservable_instant.eq((s.free==1)&(s.reserve==0)).all()
for filename,a,b in [('sejours','entree','sortie'),('reservations','debut','fin')]:
    events=pd.read_csv(root/(filename+'.csv'))
    if filename=='reservations':events=events[events.statut!='annulee']
    for _,g in events.sort_values(a).groupby('place'):
        assert all(t<=u for t,u in zip(g[b],g[a].iloc[1:]))
pred=pd.read_csv(root/'previsions.csv')
w=json.loads((root/'poids_demo_28.json').read_text())
x=np.array([features(p,t) for p,t in zip(s.place,s.timestamp_ms)])
assert x.shape==(37960,7) and 0<=prob(w,x[0])<=1
X=np.column_stack((x[:,1:],[datetime.fromtimestamp(t/1000,TZ).weekday() for t in s.timestamp_ms],s.periode.eq('examens'),s.periode.eq('vacances')))
m=xgb.XGBClassifier()
m.load_model(root/'xgboost_simulation.json')
if app.title and json.loads((root/'grille_demo.json').read_text())['modele']=='XGBoost':
    assert np.allclose(m.predict_proba(X)[:,1],pred.score)
client=TestClient(app)
assert client.get('/health').json()['source']=='simulation'
i=next(i for i,d in enumerate(s.local) if d.startswith('2026-11-16T11:00'))
url='/mobile/forecast/'+str(s.timestamp_ms.iloc[i])
v=client.get(url+'?window=true').json()
assert v==np.round(pred.score.iloc[i:i+28].values.reshape(7,4)*100).astype(int).tolist()
assert client.get(url).json()==v[0]
assert client.get('/mobile/forecast/1').json()==[None]*4
print('OK : 37 960 observations, séjours, réservations, modèles et contrat 7 x 4.')
