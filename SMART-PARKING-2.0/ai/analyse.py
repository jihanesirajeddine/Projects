"""Analyse reproductible Smart Parking. Exécution locale sans connexion à PostgreSQL."""
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (confusion_matrix,accuracy_score,precision_score,recall_score,f1_score,
                             brier_score_loss,roc_auc_score,average_precision_score)
from xgboost import XGBClassifier
from predict import features,prob
import json
from time import perf_counter
root=Path(__file__).resolve().parent
out=root/'resultats'
out.mkdir(exist_ok=True)
def read(name):
    return pd.read_csv(root/'data'/'raw'/(name+'.csv'))
def export(df,name):
    df.to_csv(out/(name+'.csv'),index=False,encoding='utf-8-sig')
def local(v):
    return pd.to_datetime(v,utc=True,format='mixed').dt.tz_convert('Africa/Casablanca')
s=read('sensor_readings')
a=read('parking_snapshots')
e=read('parking_events')
r=read('reservations')
s['t']=local(s.measured_at)
s=s.sort_values(['t','sensor_number'])
assert not s.duplicated(['t','sensor_number']).any(), 'Examiner les doublons avant analyse'
assert s.id.is_unique and a.id.is_unique
v=s.distance_cm
s['motif']=np.select([v.isna(),v.lt(2),v.gt(400)],['absente','sous_2','dessus_400'],'valide')
s['valide']=s.motif.eq('valide')
s['role']=s.sensor_number.map({1:'P1',2:'P2',3:'P3',4:'P4',5:'Entrée',6:'Sortie'}).fillna('Hors périmètre')
export(pd.crosstab([s.sensor_number,s.role],s.motif).reset_index(),'qualite')
x=s[s.sensor_number.between(1,4)].copy()
x['place']=x.role
x['timestamp_ms']=x.t.astype('int64')//1000000
x['free']=x.distance_cm.ge(15).where(x.valide).astype('Int64')
x['jour']=x.t.dt.strftime('%Y-%m-%d')
x['heure']=x.t.dt.hour
x['weekend']=x.t.dt.weekday.ge(5)
x['serie']=x.t.diff().dt.total_seconds().gt(60).cumsum()+1
export(x,'audit_places')
d=x[x.valide].copy()
d.free=d.free.astype(int)
export(d[['timestamp_ms','place','free']],'dataset_ia')
day=x.groupby(['jour','place']).agg(total=('t','size'),valides=('valide','sum'),libres=('free','sum')).reset_index()
day['occupees']=day.valides-day.libres
day['inconnues']=day.total-day.valides
export(day,'jours')
seq=x.groupby('serie').agg(debut=('t','min'),fin=('t','max'),mesures=('t','size'),valides=('valide','sum'),libres=('free','sum')).reset_index()
export(seq,'series')
hours=d.groupby(['place','weekend','heure']).jour.nunique().reset_index(name='jours_distincts')
export(hours,'couverture_horaire')
a['date_snapshot']=local(a.recorded_at)
assert a.eval('free_places + occupied_places == total_places').all()
frame=x.groupby('t').agg(valides=('valide','sum'),libres=('free','sum'),capteurs=('t','size')).reset_index()
assert frame.capteurs.eq(4).all()
z=pd.merge_asof(frame,a.sort_values('date_snapshot'),left_on='t',right_on='date_snapshot',
                tolerance=pd.Timedelta(seconds=1),direction='nearest')
z['ecart_ms']=(z.t-z.date_snapshot).dt.total_seconds()*1000
z['comparable']=z.total_places.eq(4)&~z.id.duplicated(keep=False)
z['surplus_non_confirme']=(z.free_places-z.libres).where(z.comparable)
export(z,'rapprochement')
e['date_locale']=local(e.occurred_at)
export(pd.crosstab(e.place_code,e.event_type).reset_index(),'evenements')
r['debut']=local(r.start_at)
r['fin']=local(r.end_at)
r['minutes']=(r.fin-r.debut).dt.total_seconds()/60
r['hors_limite_actuelle']=~r.minutes.between(0,1440,inclusive='right')
export(r,'reservations_controle')
# Couper par jour local AVANT tout ajustement. Aucune distance ni détection comme variable explicative.
cut=d.jour.max()
train=d.jour.lt(cut).to_numpy()
assert train.any() and not train.all()
X=np.array([features(p,t) for p,t in zip(d.place,d.timestamp_ms)])
y=d.free.to_numpy(dtype=int)
A,B=X[train],X[~train]
u,w=y[train],y[~train]
assert len(set(u))==2, 'Deux classes nécessaires avant la dernière journée'
pred=d.loc[~train,['t','place','free','serie']].copy()
metrics=[]
def evaluate(name,p,ms=None):
    p=np.asarray(p,dtype=float)
    pred[name]=p
    hat=p>=.5
    tn,fp,fn,tp=confusion_matrix(w,hat,labels=[0,1]).ravel()
    both=len(set(w))==2
    metrics.append(dict(modele=name,n=len(w),vrais_libres=tp,fausses_libres=fp,libres_manquees=fn,
             vrais_occupes=tn,exactitude=accuracy_score(w,hat),precision_libre=precision_score(w,hat,zero_division=0) if hat.any() else None,
             rappel_libre=recall_score(w,hat,zero_division=0),f1=f1_score(w,hat,zero_division=0),
             brier=brier_score_loss(w,p),auc_roc=roc_auc_score(w,p) if both else None,
             precision_moyenne=average_precision_score(w,p) if both else None,ms_lot=ms))
evaluate('Toujours occupée',np.zeros(len(w)))
evaluate('Fréquence globale',np.full(len(w),u.mean()))
# Reproduction des 60 itérations de predict.py avec séparation par jour imposée.
weights=np.zeros(A.shape[1])
for _ in range(60):
    weights+=.5*A.T@(u-1/(1+np.exp(-(A@weights))))/len(u)
evaluate('Logistique 2.8',[prob(weights,b) for b in B])
for name,model in [
    ('Logistique régularisée',LogisticRegression(max_iter=1000)),
    ('Arbre',DecisionTreeClassifier(max_depth=4,min_samples_leaf=10,random_state=42)),
    ('Forêt',RandomForestClassifier(n_estimators=150,min_samples_leaf=5,random_state=42,n_jobs=1)),
    ('XGBoost',XGBClassifier(n_estimators=60,max_depth=3,learning_rate=.1,n_jobs=1,random_state=42))]:
    model.fit(A[:,1:],u)
    start=perf_counter()
    p=model.predict_proba(B[:,1:])[:,1]
    evaluate(name,p,(perf_counter()-start)*1000)
m=pd.DataFrame(metrics)
export(m,'scores')
export(pred,'predictions_test')
print(m.to_string(index=False))
print('Séparation',cut,'Avant',len(u),u.sum(),'Test',len(w),w.sum())
print('Instantanés comparables',z.comparable.sum(),'avec surplus',z.surplus_non_confirme.gt(0).sum())
print(day.groupby('place').sum(numeric_only=True))
print(seq.tail(1).to_string(index=False))
print('Maximum de jours comparables',hours.jours_distincts.max())
