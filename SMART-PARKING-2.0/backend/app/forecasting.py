"""Lecture des quatre places, historique local ou expérience XGBoost isolée."""
import csv, json, math, struct, logging
from datetime import datetime, timedelta, date, time
from pathlib import Path
from functools import lru_cache
from zoneinfo import ZoneInfo
from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from app.database import get_db
from app.security import staff
from app.predict import features

TZ = ZoneInfo('Africa/Casablanca')
ROOT = Path(__file__).parent
router = APIRouter(prefix='/api/v1/ai', tags=['AI'])
def f32(x):
    return struct.unpack('f',struct.pack('f',x))[0]

@lru_cache(maxsize=1)
def load():
    l=json.loads((ROOT/'xgboost_simulation.json').read_text())['learner']
    if l['objective']['name']!='binary:logistic' or l['learner_model_param']['num_feature']!='9':
        raise ValueError('Format du modèle incompatible')
    base=float(l['learner_model_param']['base_score'].strip('[]'))
    trees=[]
    for t in l['gradient_booster']['model']['trees']:
        if any(t['split_type']):raise ValueError('Arbre catégoriel')
        trees.append(list(zip(t['left_children'],t['right_children'],t['split_indices'],map(f32,t['split_conditions']))))
    return math.log(base/(1-base)),trees

def synthetic(ts):
    # Le calendrier fictif du simulateur est répété chaque année.
    d=datetime.fromtimestamp(ts/1000,TZ)
    if not 7<=d.hour<20:return [None]*4
    m=d.month*100+d.day
    vacation=701<=m<=831 or 321<=m<=328 or 1225<=m<=1231
    exam=110<=m<=124 or 601<=m<=616 or 1210<=m<=1220
    slot=ts-(d.minute%30)*60000
    bias,trees=load()
    scores=[]
    for i in range(1,5):
        x=list(map(f32,features('P'+str(i),slot)[1:]+[d.weekday(),exam,vacation]))
        logit=bias
        for tree in trees:
            j=0
            while True:
                left,right,k,value=tree[j]
                if left==-1:
                    logit+=value
                    break
                j=left if x[k]<value else right
        scores.append(round(100/(1+math.exp(-logit))))
    return scores

def history(db):
    grouped={}
    quality=[dict(total=0,valid=0) for _ in range(4)]
    rows=db.execute(text("""
        SELECT sensor_number,date_trunc('hour',measured_at AT TIME ZONE 'Africa/Casablanca'),
        count(*),count(*) FILTER(WHERE distance_cm BETWEEN 2 AND 400),
        avg((distance_cm>=15)::int) FILTER(WHERE distance_cm BETWEEN 2 AND 400)
        FROM sensor_readings WHERE sensor_number BETWEEN 1 AND 4
        AND measured_at BETWEEN now()-interval '60 days' AND now()
        GROUP BY 1,2
    """))
    for i,t,total,valid,ratio in rows:
        quality[i-1]['total']+=total
        quality[i-1]['valid']+=valid
        if valid:grouped.setdefault((i,t.hour,t.weekday()<5),[]).append(float(ratio))
    def estimate(ts):
        t=datetime.fromtimestamp(ts/1000,TZ)
        out=[]
        for i in range(1,5):
            sample=grouped.get((i,t.hour,t.weekday()<5),[])
            out.append(round(100*sum(sample)/len(sample)) if len(sample)>=3 else None)
        return out
    return estimate,quality

def series(db,times,simulation,quality=False):
    hist,q=history(db) if quality or not simulation else (None,None)
    if simulation:
        try:return 'simulation',[synthetic(t) for t in times],q
        except (OSError,ValueError,IndexError,KeyError,TypeError,OverflowError):
            logging.exception('XGBoost indisponible')
            if hist is None:hist,q=history(db)
    return 'fallback' if simulation else 'history',[hist(t) for t in times],q

@router.get('/week')
def week(start:date,simulation:bool=False,db=Depends(get_db),user=Depends(staff)):
    if not 2000<=start.year<=2099:
        from fastapi import HTTPException
        raise HTTPException(422,'Date hors plage')
    dates=[start+timedelta(days=i) for i in range(7)]
    times=[int(datetime.combine(d,time(h),tzinfo=TZ).timestamp()*1000) for d in dates for h in range(7,20)]
    source,values,q=series(db,times,simulation,True)
    with (ROOT/'scores.csv').open(encoding='utf8') as f:
        metrics=[r for r in csv.DictReader(f) if r['periode']=='test']
    return dict(source=source,dates=dates,values=values,quality=q,metrics=metrics)
