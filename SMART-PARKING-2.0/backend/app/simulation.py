"""Shared simulation overlay. Never publishes MQTT or writes sensor readings."""
from typing import Literal
import json, time
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from pydantic import BaseModel, Field
from app.database import engine, get_db
from app.security import require_user, admin

router = APIRouter(prefix='/api/v1/simulation')
places = ['P1','P2','P3','P4']

def install():
    with engine.begin() as db:
        db.execute(text("CREATE TABLE IF NOT EXISTS parking_simulation (id int PRIMARY KEY CHECK(id=1), config jsonb NOT NULL)"))
        db.execute(text("INSERT INTO parking_simulation VALUES (1,CAST(:cfg AS jsonb)) ON CONFLICT DO NOTHING"),
                   {'cfg':json.dumps(dict(mode='real',seconds=30,bits=0,anchor=0,rev=0))})

def config(db, lock=False):
    return db.scalar(text('SELECT config FROM parking_simulation WHERE id=1'+(' FOR UPDATE' if lock else '')))

def save(db,c,settings=True):
    if settings:c['rev']+=1
    db.execute(text('UPDATE parking_simulation SET config=CAST(:cfg AS jsonb) WHERE id=1'),{'cfg':json.dumps(c)})

def mask(c,now):
    if c['mode']!='auto':return c['bits']
    # Gray code toggles one bay at each step, independent of connected clients.
    step=max(0,int((now-c['anchor'])//c['seconds']))%16
    return c['bits'] ^ step ^ (step>>1)

def view(db,c):
    if c['mode']=='real':return dict(mode='real',seconds=c['seconds'],rev=c['rev'])
    now=time.time()
    bits=mask(c,now)
    bays={p:('occupied' if bits&(1<<i) else 'free') for i,p in enumerate(places)}
    reserved,inside=[],[]
    for code,arrived in db.execute(text("""
        SELECT r.place_code,(t.arrival IS NOT NULL AND t.departure IS NULL)
        FROM reservations r LEFT JOIN mobile_tickets t ON r.reference=t.ref
        WHERE r.status IN ('CONFIRMED','PENDING') AND r.place_code IN ('P1','P2','P3','P4')
          AND (r.end_at>now() OR (t.arrival IS NOT NULL AND t.departure IS NULL))
    """)):
        (inside if arrived else reserved).append(code)
    physical=list(db.scalars(text("SELECT place_code FROM parking_sessions WHERE entry_at IS NOT NULL AND exit_at IS NULL AND status IN ('ACTIVE','PAYMENT_PENDING') AND place_code IN ('P1','P2','P3','P4')")))
    for p in reserved:bays[p]='reserved'
    for p in physical:bays[p]='occupied'
    for p in inside:bays[p]='occupied'
    lane=c.get('lane') if now<c.get('until',0) else None
    return dict(mode=c['mode'],seconds=c['seconds'],rev=c['rev'],bays=bays,
                locked=sorted(set(reserved+inside+physical)),inside=inside,physical=physical,lane=lane)

class Change(BaseModel):
    mode: Literal['real','manual','auto']
    seconds: int=Field(ge=5,le=3600,strict=True)
    rev: int=Field(ge=0)
    place: Literal['P1','P2','P3','P4']|None=None
    occupied: bool|None=None

@router.get('')
def read(db=Depends(get_db),user=Depends(require_user)):
    return view(db,config(db))

@router.put('')
def update(change:Change,db=Depends(get_db),user=Depends(admin)):
    c=config(db,True)
    if c['rev']!=change.rev:raise HTTPException(409,'Settings changed. Refresh and retry.')
    current=view(db,c)
    if change.mode=='real' and current.get('inside'):
        raise HTTPException(409,'Simulate departure from each active mobile ticket first.')
    now=time.time()
    bits=mask(c,now)
    if change.place:
        if change.mode!=c['mode'] or change.mode=='real' or change.occupied is None:
            raise HTTPException(409,'Select simulation first.')
        if change.place in current['locked']:raise HTTPException(409,'This space is protected by a booking.')
        flag=1<<places.index(change.place)
        bits=bits|flag if change.occupied else bits&~flag
    c.update(mode=change.mode,seconds=change.seconds,bits=bits,anchor=now)
    if change.mode=='real':c.update(lane=None,until=0)
    save(db,c)
    result=view(db,c)
    db.commit()
    return result

def passage(db,r,entry):
    c=config(db,True)
    if c['mode']=='real':raise HTTPException(403,'Simulation inactive')
    if db.scalar(text('SELECT 1 FROM parking_sessions WHERE reservation_id=:id'),{'id':r.id}):
        raise HTTPException(409,'Session déjà gérée par le parking')
    state=view(db,c)
    if entry and (r.place_code in state['inside']+state['physical'] or db.scalar(text("""
        SELECT 1 FROM reservations WHERE place_code=:p AND id<>:id
        AND status IN ('PENDING','CONFIRMED') AND start_at<=now() AND end_at>now()
    """),{'p':r.place_code,'id':r.id})):
        raise HTTPException(409,'Place déjà utilisée')
    now=time.time()
    c.update(bits=mask(c,now)&~(1<<places.index(r.place_code)),anchor=now,
             lane='entry' if entry else 'exit',until=now+10)
    save(db,c,settings=False)

def protect_ticket(db,reference):
    if db.scalar(text("SELECT to_regclass('mobile_tickets') IS NOT NULL")) and db.scalar(text(
            'SELECT 1 FROM mobile_tickets WHERE ref=:ref AND arrival IS NOT NULL AND departure IS NULL'),
            {'ref':reference}):
        raise HTTPException(409,'Complete the simulated departure on the mobile ticket first.')
