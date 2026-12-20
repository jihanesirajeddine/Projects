"""Modèle temporel de référence, entraîné à partir de mesures annotées."""
import csv, math, json, sys
from datetime import datetime
from zoneinfo import ZoneInfo

def features(place, ts):
    d=datetime.fromtimestamp(ts/1000,ZoneInfo('Africa/Casablanca'))
    h=2*math.pi*(d.hour+d.minute/60)/24
    return [1, math.sin(h), math.cos(h),int(d.weekday()>=5)]+[int(place==p) for p in ['P2','P3','P4']]

def prob(w,x):
    return 1/(1+math.exp(-sum(a*b for a,b in zip(w,x))))

def train(path,output):
    with open(path,encoding='utf-8-sig') as f:
        rows=sorted((int(r['timestamp_ms']),r['place'],int(r['free'])) for r in csv.DictReader(f) if r['free'] in ('0','1') and r['place'] in ['P1','P2','P3','P4'])
    if len(rows)<40:raise ValueError('Au moins 40 mesures valides pour un essai technique')
    split=rows[int(len(rows)*.8)][0]
    learn=[(features(p,t),y) for t,p,y in rows if t<split]
    test=[(features(p,t),y) for t,p,y in rows if t>=split]
    if len(set(y for x,y in learn))<2:raise ValueError('Deux classes et des dates distinctes nécessaires')
    w=[0.]*7
    for _ in range(60):
        delta=[0.]*7
        for x,y in learn:
            err=y-prob(w,x)
            for j,a in enumerate(x):delta[j]+=err*a
        w=[a+0.5*b/len(learn) for a,b in zip(w,delta)]
    avg=sum(y for x,y in learn)/len(learn)
    print('Test chronologique',len(test),'Brier modèle',sum((prob(w,x)-y)**2 for x,y in test)/len(test),'Brier fréquence globale',sum((avg-y)**2 for x,y in test)/len(test))
    with open(output,'w') as f:json.dump(w,f)

if __name__=='__main__':train(sys.argv[1],sys.argv[2])
