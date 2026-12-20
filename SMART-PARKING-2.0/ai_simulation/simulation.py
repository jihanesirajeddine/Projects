"""Expérience synthétique. Aucune lecture ni écriture PostgreSQL."""
from pathlib import Path
from datetime import datetime, timedelta,date
from zoneinfo import ZoneInfo
import json
import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.ensemble import RandomForestClassifier
from sklearn.tree import DecisionTreeClassifier
from sklearn.metrics import brier_score_loss,roc_auc_score,average_precision_score,confusion_matrix
from xgboost import XGBClassifier
from predict import features,prob

BASE=Path(__file__).resolve().parent
TZ=ZoneInfo("Africa/Casablanca")
SEED=2806
def period(day):
    md=day.month*100+day.day
    if 701<=md<=831 or 321<=md<=328 or 1225<=md<=1231:return 'vacances'
    if 110<=md<=124 or 601<=md<=616 or 1210<=md<=1220:return 'examens'
    return 'cours'

def generate():
    g=np.random.default_rng(SEED)
    rows=[]; sessions=[]; bookings=[]; refused=0
    for day in pd.date_range('2026-01-01','2026-12-31'):
        start=datetime.combine(day.date(),datetime.min.time(),tzinfo=TZ).replace(hour=7)
        def at(j):return (start+timedelta(minutes=30*int(j))).isoformat()
        fac=[1,.98,.96,.89,.75,.36,.12][day.weekday()]*{'vacances':.19,'examens':1.25,'cours':1}[period(day)]*g.lognormal(0,.22)
        # Les réservations sont traitées avant les arrivées spontanées.
        book=np.zeros((26,4),dtype=int)
        cars=np.zeros_like(book)
        def park(j,k,p,ref):
            sid=len(sessions)+1
            assert not cars[j:k,p].any()
            cars[j:k,p]=sid
            sessions.append([sid,'P'+str(p+1),at(j),at(k),ref or '',30*(k-j),5*((k-j+1)//2)])
        for _ in range(g.poisson(5*fac)):
            j=g.choice([1,2,3,4,6,8,12,13,14,16,18])
            k=min(26,j+g.integers(2,9))
            ok=np.where(~book[j:k].any(axis=0))[0]
            if not len(ok):continue
            p=g.choice(ok)
            bid=len(bookings)+1
            status=g.choice(['annulee','absence','honoree'],p=[.13,.07,.80])
            bookings.append([bid,'P'+str(p+1),at(j),at(k),status])
            if status!='annulee':
                book[j:k,p]=bid
                if status=='honoree':park(j,k,p,bid)
        panne=[0]*4
        for j in range(26):
            h=7+j/2
            rate=.14+1.82*np.exp(-((h-8.5)/1.21)**2)+.88*np.exp(-((h-10.6)/1.1)**2)+1.32*np.exp(-((h-14)/1.34)**2)+.39*np.exp(-((h-16.3)/1.1)**2)
            for _ in range(g.poisson(rate*fac)):
                k=min(26,j+g.choice([1,2,3,4,5,6,8],p=[.06,.12,.18,.29,.13,.14,.08]))
                ok=np.where(~(cars[j:k].any(axis=0)|book[j:k].any(axis=0)))[0]
                if not len(ok):
                    refused+=1
                    continue
                weights=np.array([1.6,1.25,1,.75])[ok]
                park(j,k,g.choice(ok,p=weights/weights.sum()),0)
            for p in range(4):
                free=int(not cars[j,p])
                if not panne[p] and g.random()<.012:panne[p]=int(g.integers(1,5))
                if panne[p]:
                    panne[p]-=1
                    dist=g.choice([np.nan,403.55,1.97])
                else:dist=round(float(np.clip(g.normal(34,3) if free else g.normal(8,1.5),2.1,60)),2)
                rows.append(['simulation',int(datetime.fromisoformat(at(j)).timestamp()*1000),at(j),'P'+str(p+1),period(day),free,int(book[j,p]>0),int(free and not book[j,p]),dist,'inconnu' if not 2<=dist<=400 else 'libre' if dist>=15 else 'occupe',5])
    df=pd.DataFrame(rows,columns='source timestamp_ms local place periode free reserve reservable_instant distance_cm etat_capteur tarif_mad_h'.split())
    for name,content,cols in [('sejours',sessions,'id place entree sortie reservation_id minutes montant_theorique_mad'),('reservations',bookings,'id place debut fin statut')]:
        pd.DataFrame(content,columns=cols.split()).assign(source='simulation').to_csv(BASE/(name+'.csv'),index=False)
    assert len(df)==365*26*4 and not df.duplicated(['place','timestamp_ms']).any()
    assert (df.free==0).sum()==sum(s[-2]//30 for s in sessions)
    df.to_csv(BASE/'parking_simule.csv',index=False)
    df[['timestamp_ms','place','free']].to_csv(BASE/'compat_28_synthetique.csv',index=False)
    print('Observations, séjours, réservations, demandes spontanées refusées',len(df),len(sessions),len(bookings),refused)
    return df

def evaluate(d):
    # Uniquement les informations calendaires connues avant le trajet.
    x=np.array([features(p,t) for p,t in zip(d.place,d.timestamp_ms)])
    weekdays=np.array([datetime.fromtimestamp(t/1000,TZ).weekday() for t in d.timestamp_ms])
    X=np.column_stack((x[:,1:],weekdays,d.periode.eq('examens'),d.periode.eq('vacances')))
    y=d.free.values
    month=d.local.str[5:7].astype(int)
    tr=(month<=8).to_numpy(); va=month.between(9,10).to_numpy(); te=(month>=11).to_numpy()
    assert (tr|va|te).all() and not (tr&te).any()
    w=np.zeros(7)
    for _ in range(60):
        w+=.5*x[tr].T@(y[tr]-1/(1+np.exp(-x[tr]@w)))/tr.sum()
    (BASE/'poids_demo_28.json').write_text(json.dumps(w.tolist()))
    preds={'Fréquence':np.full(len(y),y[tr].mean()),'Logistique 2.8':np.array([prob(w,z) for z in x])}
    for name,model in [('Logistique enrichie',LogisticRegression(max_iter=1000)),
          ('Arbre',DecisionTreeClassifier(max_depth=8,min_samples_leaf=50,random_state=SEED)),
          ('Forêt',RandomForestClassifier(n_estimators=120,min_samples_leaf=25,random_state=SEED,n_jobs=2)),
          ('XGBoost',XGBClassifier(n_estimators=90,max_depth=4,learning_rate=.08,random_state=SEED,n_jobs=2))]:
        model.fit(X[tr],y[tr])
        if name=="XGBoost":model.save_model(BASE/"xgboost_simulation.json")
        preds[name]=model.predict_proba(X)[:,1].astype(float)
    winner=min(preds,key=lambda k:brier_score_loss(y[va],preds[k][va]))
    print('Choix validation',winner)
    scores=[]
    for split,mask in [('validation',va),('test',te)]:
        for name,p in preds.items():
            a=y[mask]; b=p[mask]
            tn,fp,fn,tp=confusion_matrix(a,b>=.5).ravel()
            scores.append(dict(periode=split,modele=name,n=len(a),brier=brier_score_loss(a,b),roc_auc=roc_auc_score(a,b),precision_moyenne=average_precision_score(a,b),exactitude=(tn+tp)/len(a),rappel_libre=tp/(tp+fn),precision_libre=tp/(tp+fp),f1=2*tp/(2*tp+fp+fn),VP=tp,FP=fp,VN=tn,FN=fn))
    metrics=pd.DataFrame(scores)
    metrics.to_csv(BASE/'scores.csv',index=False)
    print(metrics.round(4).to_string(index=False))
    d=d.copy()
    d['score']=preds[winner]
    d['lot']=np.select([tr,va],['apprentissage','validation'],'test')
    d[['local','place','lot','free','score']].to_csv(BASE/'previsions.csv',index=False)
    grid={k:np.round(g.score.values.reshape(26,4)*100).astype(int).tolist() for k,g in d.groupby(d.local.str[:10])}
    data=dict(modele=winner,grille=grid,scores=metrics.to_dict('records'),effectifs=[int(a.sum()) for a in [tr,va,te]])
    (BASE/'grille_demo.json').write_text(json.dumps(data,ensure_ascii=False),encoding='utf8')
    if (BASE/'modele.html').exists():
        (BASE/'Demo.html').write_text((BASE/'modele.html').read_text(encoding='utf8').replace('/*GRILLE*/',json.dumps(data,ensure_ascii=False)),encoding='utf8')
if __name__=='__main__': evaluate(generate())
