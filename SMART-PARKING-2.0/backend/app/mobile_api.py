"""Routes mobiles. Mode autonome SQLite ou inclusion dans app.main."""
import os, secrets, time, hashlib, hmac, re, smtplib, ssl, threading
from email.message import EmailMessage
from datetime import datetime, timezone
from contextlib import contextmanager
from fastapi import FastAPI, APIRouter, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
import jwt
from sqlalchemy import Column, String, Integer, Float, JSON, DateTime, create_engine, text, select
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.exc import IntegrityError

linked = __package__ == 'app'
if linked:
    from app import simulation
    from app.database import engine, SessionLocal
    from app.models.reservation import Reservation as R
    from app.models.parking_session import ParkingSession
    from app.models.sensor_reading import SensorReading as Sensor
    from app.services.barrier_service import get_barrier_status, send_barrier_command
else:
    engine = create_engine('sqlite:///'+os.getenv('PARK_DB','parking.sqlite'))
    SessionLocal = sessionmaker(bind=engine)
    B = declarative_base()
    class R(B):
        __tablename__='reservations'
        id=Column(Integer,primary_key=True)
        reference=Column(String,unique=True)
        customer_name=Column(String)
        customer_phone=Column(String)
        vehicle_plate=Column(String)
        place_code=Column(String)
        start_at=Column(DateTime)
        end_at=Column(DateTime)
        status=Column(String)
    B.metadata.create_all(engine)

Base=declarative_base()
class User(Base):
    __tablename__='mobile_users'
    email=Column(String,primary_key=True)
    uid=Column(String,unique=True)
    name=Column(String)
    phone=Column(String,default='')
    password=Column(String)
    cars=Column(JSON,default=list)
    reset=Column(String)
    until=Column(Float,default=0)
    attempts=Column(Integer,default=0)
    version=Column(Integer,default=1)

class Pass(Base):
    __tablename__='mobile_tickets'
    ref=Column(String,primary_key=True)
    uid=Column(String,index=True)
    qr=Column(String,unique=True)
    arrival=Column(Float)
    departure=Column(Float)

class Quote(Base):
    __tablename__='mobile_checkout'
    ref=Column(String,primary_key=True)
    method=Column(String,nullable=False)
    cents=Column(Integer,nullable=False)
    receipt=Column(String,nullable=False,unique=True)

class MobileAdmin(Base):
    __tablename__='mobile_admins'
    uid=Column(String,primary_key=True)

if not linked: Base.metadata.create_all(engine)
from datetime import timedelta
from contextlib import asynccontextmanager
import logging
def expire(db):
    cutoff=datetime.now(timezone.utc)-timedelta(minutes=10)
    q=db.query(R).join(Pass,Pass.ref==R.reference).filter(R.status=='CONFIRMED',Pass.arrival.is_(None),R.start_at<=cutoff,R.end_at>cutoff)
    if linked:
        q=q.filter(~db.query(ParkingSession.id).filter(ParkingSession.reservation_id==R.id).exists())
    for r in q.with_for_update(of=R,skip_locked=True).all():
        if linked and db.query(ParkingSession.id).filter_by(reservation_id=r.id).first():continue
        r.status='CANCELLED'
    db.commit()

@asynccontextmanager
async def lifecycle(app):
    stop=threading.Event()
    def monitor():
        while not stop.is_set():
            try:
                with lock,SessionLocal() as db:expire(db)
            except Exception:logging.exception('Expiration des réservations mobiles')
            stop.wait(5)
    worker=threading.Thread(target=monitor,daemon=True)
    worker.start()
    try:yield
    finally:stop.set();worker.join(2)
router=APIRouter(prefix='/mobile',lifespan=lifecycle)
app=FastAPI()
app.add_middleware(CORSMiddleware,allow_origins=['http://localhost:8081','http://localhost:8082'],allow_headers=['*'],allow_methods=['POST'])
if linked:
    from dotenv import load_dotenv
    load_dotenv(".env")
key=os.getenv('PARK_SECRET') or secrets.token_hex(48)
if len(key)<32: raise RuntimeError('PARK_SECRET trop court')
lock=threading.Lock()
price=max(0,float(os.getenv('PARK_RATE','5')))
demo=[8,55,10,42,8,8]
def check(ok,msg='Données invalides',code=400):
    if not ok: raise HTTPException(code,msg)

def password(p,salt=None):
    salt=salt or secrets.token_hex(16)
    return salt+':'+hashlib.scrypt(p.encode(),salt=salt.encode(),n=2**15,r=8,p=1,maxmem=67108864).hex()

def matches(p,h): return hmac.compare_digest(h,password(p,h.split(':')[0]))
def ms(dt): return round((dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).timestamp()*1000)
def role(db,u):
    return 'admin' if db.get(MobileAdmin,u.uid) else 'driver'

def authenticate(db,header):
    try:
        d=jwt.decode(header.removeprefix('Bearer '),key,algorithms=['HS256'])
        u=db.get(User,d['sub'])
        check(u and u.version==d['v'] and u.uid==d['uid'],'Session expirée',401)
        return u
    except jwt.InvalidTokenError: raise HTTPException(401,'Session expirée')

def measurements(db):
    if not linked:
        return demo.copy(), []
    from app.models.parking_place import ParkingPlace
    records = {p.place_code: p for p in db.query(ParkingPlace).filter(
        ParkingPlace.place_code.in_(["P1","P2","P3","P4"]))}
    values, spots = [], []
    now = time.time() * 1000
    for i in range(1,7):
        q = select(Sensor).where(Sensor.sensor_number == i).order_by(
            Sensor.measured_at.desc(),Sensor.id.desc()).limit(1)
        x = db.scalar(q)
        v = float(x.distance_cm or 0) if x else 0
        fresh = x is not None and 0 <= now-ms(x.measured_at) < 15000
        valid = fresh and 2 <= v <= 400
        values.append(v if valid else None)
        if i > 4: continue
        info = dict(reason='live' if valid else ('echo' if fresh else 'stale' if x else 'missing'),
                    raw=v if fresh else None,last=None,at=None)
        if not valid:
            # Les valeurs de secours sont uniquement informatives.
            previous = db.scalar(q.where(Sensor.distance_cm.between(2,400)))
            place = records.get(f'P{i}')
            if previous and ms(previous.measured_at)<=now:
                info.update(last='occupied' if previous.distance_cm<15 else 'free',
                            at=ms(previous.measured_at))
            if place and place.status in ('free','occupied') and place.updated_at and (
                    (info['at'] or 0)<ms(place.updated_at)<=now):
                info.update(last=place.status,at=ms(place.updated_at))
        spots.append(info)
    return values,spots

def readings(db):
    return measurements(db)[0]

def bookings(db,u):
    out=[]
    q=db.query(R,Pass,Quote).outerjoin(Quote,Quote.ref==R.reference).outerjoin(Pass,Pass.ref==R.reference)
    if linked:
        q=q.add_entity(ParkingSession).outerjoin(ParkingSession,ParkingSession.reservation_id==R.id)
    for r,t,payment,*sessions in q.all():
        own=t and t.uid==u.uid
        if not own and (r.status not in ['CONFIRMED','PENDING'] or ms(r.end_at)<time.time()*1000):continue
        data=dict(id=r.reference if own else 'busy-'+str(r.id),place=r.place_code,start=ms(r.start_at),end=ms(r.end_at),status=r.status,mine=bool(own))
        if own:data.update(plate=r.vehicle_plate,qr=t.qr,arrival=t.arrival,departure=t.departure)
        if own and payment:
            data['payment']=dict(method=payment.method,cents=payment.cents,receipt=payment.receipt)
        if own and sessions and sessions[0]:
            active=sessions[0]
            data.update(arrival=ms(active.entry_at) if active.entry_at else None,
                        departure=ms(active.exit_at) if active.exit_at else None)
        out.append(data)
    return out

if linked:
    from .sandbox import providers, transaction
else:
    def providers():return {}

def sandbox(db,u,data,op):
    check(linked,'Serveur intégré requis')
    ref=str(data.get('id',''))
    item=db.query(Pass,R,Quote).join(R,R.reference==Pass.ref).join(Quote,Quote.ref==Pass.ref).filter(Pass.ref==ref,Pass.uid==u.uid).first()
    check(item,'Ticket introuvable',404)
    t,r,q=item
    check(r.status=='CONFIRMED' and ms(r.end_at)>time.time()*1000 and q.method in providers() and q.cents>0,'Ticket inactif ou mode indisponible',409)
    method,receipt,cents=q.method,q.receipt,q.cents
    db.rollback()
    result=transaction(method,receipt,cents,op,str(data.get('session','')))
    if op=='checkout':return result
    check(result,'Paiement non validé. Terminez le test chez le prestataire.',409)
    current=db.query(R).filter_by(reference=ref).with_for_update().first()
    check(current and current.status=='CONFIRMED' and ms(current.end_at)>time.time()*1000,'Réservation inactive',409)
    updated=db.query(Quote).filter_by(ref=ref,receipt=receipt,method=method,cents=cents).update({'method':method+'_ok'})
    check(updated==1,'Ticket modifié',409)
    db.commit()
    return snapshot(db,u)

def snapshot(db,u):
    rate=db.scalar(text('SELECT hourly_rate FROM site_settings WHERE id=1')) if linked else price
    sim=simulation.view(db,simulation.config(db)) if linked else {'mode':'real'}
    distances,spots=measurements(db)
    oversight=None
    if role(db,u)=='admin':
        oversight=[dict(id=r.reference,place=r.place_code,start=ms(r.start_at),end=ms(r.end_at),status=r.status,method=pay.method if pay else None,cents=pay.cents if pay else None) for r,pay in db.query(R,Quote).outerjoin(Quote,Quote.ref==R.reference).order_by(R.start_at.desc()).limit(50)]
    limit=db.scalar(text("SELECT max_booking_hours FROM site_settings WHERE id=1")) if linked else 24
    return dict(contact={k:os.getenv("PARK_"+k.upper(),"") for k in ("phone","email","hours","address")},providers=providers(),maxHours=min(24,limit or 24),oversight=oversight,user=dict(name=u.name,email=u.email,phone=u.phone,role=role(db,u)),cars=u.cars,rows=bookings(db,u),
        simulation=sim,sensors=distances,spots=spots,rate=float(rate),source='SIM' if sim['mode']!='real' else ('Simulation' if engine.url.database=='smartparking_labo26' else 'ESP32' if any(x is not None for x in distances) else 'API') if linked else 'Simulation',
        gates=dict(mode='SIM',**{side:'OPEN' if sim.get('lane')==side else 'CLOSED' for side in ('entry','exit')}) if sim['mode']!='real' else get_barrier_status() if linked else {'mode':'SIM','entry':'SIM','exit':'SIM'})

def send(email,code):
    m=EmailMessage()
    m['From']=os.environ['SMTP_USER']
    m['To']=email
    m['Subject']='Smart Parking • code de récupération'
    m.set_content('Votre code valable 10 minutes : '+code)
    with smtplib.SMTP_SSL(os.environ['SMTP_HOST'],int(os.getenv('SMTP_PORT','465')),context=ssl.create_default_context(),timeout=8) as s:
        s.login(m['From'],os.environ['SMTP_PASSWORD'])
        s.send_message(m)

@router.post('/{op}')
def action(op:str,data:dict,authorization:str=Header(default='')):
    if op in ('checkout','settle'):
        with SessionLocal() as db:
            return sandbox(db,authenticate(db,authorization),data,op)
    with lock,SessionLocal() as db:
        email=str(data.get('email','')).strip().lower()
        p=str(data.get('password',''))
        name=str(data.get('name','')).strip()[:120]
        phone=str(data.get('phone','')).strip()[:30]
        if op in ['login','register','forgot','reset']:
            check(re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',email) and len(email)<255)
            u=db.get(User,email)
            if op=='forgot':
                check(all(os.getenv(x) for x in ['SMTP_HOST','SMTP_PASSWORD','SMTP_USER']),'SMTP non configuré',503)
                if u and u.until<time.time()+540:
                    code=str(secrets.randbelow(1000000)).zfill(6)
                    u.reset=password(code);u.until=time.time()+600;u.attempts=0
                    send(email,code);db.commit()
                return {'ok':True}
            check(8<=len(p)<=128,'Mot de passe de 8 à 128 caractères')
            if op=='reset':
                check(u and u.reset and u.until>time.time() and u.attempts<5,'Code expiré')
                u.attempts+=1;db.commit()
                check(matches(str(data.get('code','')),u.reset),'Code incorrect')
                u.password=password(p);u.reset=None;u.version+=1;db.commit()
                return {'ok':True}
            if op=='register':
                check(not u and len(name)>=2,'Adresse déjà utilisée ou nom invalide')

                u=User(uid=secrets.token_hex(16),email=email,name=name,phone=phone,password=password(p))
                db.add(u);db.commit()
            check(u and matches(p,u.password),'Identifiants invalides')
            token=jwt.encode(dict(sub=u.email,v=u.version,uid=u.uid,exp=int(time.time())+86400),key,algorithm='HS256')
            return {**snapshot(db,u),'token':token}

        u=authenticate(db,authorization)
        if linked and op in ('entry','exit','close','verify') and not (
                op in ('entry','exit') and data.get('simulation') is True and simulation.config(db)['mode']!='real'):
            raise HTTPException(403,'Contrôle physique désactivé dans cette version.')
        if op=='state':return snapshot(db,u)
        if op=='profile':
            check(len(name)>=2)
            u.name=name;u.phone=phone
            if p:
                check(matches(str(data.get('old','')),u.password) and 8<=len(p)<=128)
                u.password=password(p);u.version+=1;u.reset=None
                db.commit();return {'logout':True}
        elif op=='delete':
            check(matches(p,u.password),'Mot de passe incorrect')
            if linked:
                active=db.query(ParkingSession).join(R,R.id==ParkingSession.reservation_id).join(Pass,Pass.ref==R.reference).filter(Pass.uid==u.uid,ParkingSession.exit_at.is_(None)).first()
                check(not active,'Session en cours',409)
            for t in db.query(Pass).filter_by(uid=u.uid):
                r=db.query(R).filter_by(reference=t.ref).first()
                if r:
                    check(not t.arrival or t.departure,'Session en cours')
                    if r.status in ['CONFIRMED','PENDING']:r.status='CANCELLED'
                    r.customer_name='Compte supprimé';r.vehicle_plate='--';r.customer_phone='------'
                db.delete(t)
            db.delete(u);db.commit();return {'logout':True}
        elif op=='cars':
            cars=data.get('cars')
            check(isinstance(cars,list) and len(cars)<=20)
            check(all(isinstance(c,dict) and all(isinstance(c.get(k),str) and len(c[k])<=30 for k in ['plate','model','color','type']) and len(c['plate'].strip())>=2 for c in cars))
            check(len({c['plate'].upper() for c in cars})==len(cars))
            u.cars=cars
        elif op in ['book','cancel','entry','exit','verify','close']:
            if op in ('entry','book','verify'):expire(db)
            if linked and engine.dialect.name=='postgresql' and op in ['book','cancel']:
                db.execute(text('SELECT pg_advisory_xact_lock(9202601)'))
            ref=data.get('id')
            t=db.get(Pass,ref) if ref else None
            if op=='verify' or (op in ['entry','exit'] and data.get('scan')):
                check(role(db,u)=='admin','Accès refusé',403)
                t=db.query(Pass).filter_by(qr=data.get('scan')).first()
                check(t,'Ticket inconnu')
            elif op=='close':
                check(role(db,u)=='admin','Accès refusé',403)
                side=data.get('side')
                check(side in ['entry','exit'])
                v=readings(db)[4 if side=='entry' else 5]
                check(v and v>=20,'Voie inconnue ou occupée')
                if linked:command(side,'CLOSE')
                return snapshot(db,u)
            elif ref or op!='book':check(t and t.uid==u.uid,'Accès refusé',403)
            r=db.query(R).filter_by(reference=t.ref).with_for_update().first() if t else None
            if linked and r and op in ['cancel','book']:
                check(not db.query(ParkingSession.id).filter_by(reservation_id=r.id).first(), 'Gérée par une session de stationnement',409)
            if t:check(r and r.status=='CONFIRMED','Réservation inactive')
            now=time.time()*1000
            if op=='verify':
                return dict(id=t.ref,place=r.place_code,start=ms(r.start_at),end=ms(r.end_at),plate=r.vehicle_plate,arrival=t.arrival)
            if op=='book':
                s,e=data.get('start'),data.get('end')
                place,plate=data.get('place'),data.get('plate')
                check(isinstance(s,int) and isinstance(e,int) and 0<s<e<4102444800000 and e>now)
                check(e-s<=86400000,'Durée maximale de 24 h',422)
                check(place in ['P1','P2','P3','P4'] and any(c['plate']==plate for c in u.cars))
                plate=' '.join(plate.upper().split())
                if t and t.arrival:check(s==ms(r.start_at) and place==r.place_code and plate==r.vehicle_plate and e>ms(r.end_at))
                else:check(s>now,'Choisir une date future')
                start,end=[datetime.fromtimestamp(x/1000,timezone.utc) for x in (s,e)]
                if linked:
                    maximum=db.scalar(text('SELECT max_booking_hours FROM site_settings WHERE id=1'))
                    check(not maximum or e-s<=maximum*3600000,'Durée maximale dépassée',422)
                    check(db.scalar(text('SELECT id FROM parking_places WHERE place_code=:p FOR UPDATE'),{'p':place}), 'Place non configurée',404)
                q=db.query(R).filter(R.status.in_(['PENDING','CONFIRMED']),R.start_at<end,R.end_at>start,((R.place_code==place)|(R.vehicle_plate==plate)))
                if r:q=q.filter(R.id!=r.id)
                check(not q.first(),'Conflit de réservation',409)
                if not r:
                    ref='SP-'+secrets.token_hex(6).upper()
                    r=R(reference=ref,status='CONFIRMED',customer_name=u.name,customer_phone=u.phone or '------')
                    t=Pass(ref=ref,uid=u.uid,qr=secrets.token_urlsafe(24))
                    db.add_all([r,t])
                method=data.get('method','onsite')
                check(method in ('onsite','test','paypal','stripe'),'Mode de paiement invalide')
                if method in ('paypal','stripe'):check(method in providers(),'Prestataire de test non configuré')
                from decimal import Decimal, ROUND_HALF_UP
                rate=db.scalar(text('SELECT hourly_rate FROM site_settings WHERE id=1')) if linked else price
                cents=int((Decimal(str(rate))*(e-s)/36000).quantize(Decimal(1),rounding=ROUND_HALF_UP))
                check('cents' not in data or data['cents']==cents,'Tarif modifié, vérifiez le nouveau montant',409)
                db.merge(Quote(ref=t.ref,method=method,cents=cents,receipt='SPM-'+secrets.token_hex(6).upper()))
                r.place_code=place;r.start_at=start;r.end_at=end;r.vehicle_plate=plate
            elif op=='cancel':
                check(not t.arrival)
                r.status='CANCELLED'
            else:
                entry=op=='entry'
                check((not t.arrival and ms(r.start_at)-900000<=now<ms(r.end_at)) if entry else (t.arrival and not t.departure),'Accès hors créneau ou passage déjà enregistré')
                if linked:
                    check(data.get('simulation') is True,'Commande physique désactivée',403)
                    simulation.passage(db,r,entry)
                else:
                    values=readings(db)
                    check(values[4 if entry else 5] and values[4 if entry else 5]<20,'Aucun véhicule détecté')
                    if entry:check((values[int(r.place_code[1])-1] or 0)>=15,'Place occupée ou inconnue')
                if entry:t.arrival=now
                else:t.departure=now;r.status='COMPLETED'
        else:raise HTTPException(404)
        db.commit()
        return snapshot(db,u)

def command(side,action):
    check(not linked and os.getenv('PARK_HARDWARE')=='1','Commande matérielle désactivée',403)
    try:send_barrier_command(side,action)
    except (PermissionError,ConnectionError,ValueError) as e:raise HTTPException(409,str(e))


if linked:
    from app.predict import features,prob
else:
    from predict import features,prob
import json
@router.get('/forecast/{ts}')
def forecast(ts:int,window:bool=False,authorization:str=Header(default='')):
    with SessionLocal() as db:
        authenticate(db,authorization)
    check(0<ts<4102444800000)
    path=os.getenv('PARK_MODEL')
    if not path:
        if not linked:return []
        from zoneinfo import ZoneInfo
        zone=ZoneInfo('Africa/Casablanca')
        target=datetime.fromtimestamp(ts/1000,zone)
        with SessionLocal() as db:
            rows=db.execute(text('''SELECT sensor_number, date_trunc('hour', measured_at AT TIME ZONE 'Africa/Casablanca') AS bucket,
                   avg(CASE WHEN distance_cm>=15 THEN 1.0 ELSE 0 END) AS ratio
                   FROM sensor_readings WHERE sensor_number BETWEEN 1 AND 4 AND distance_cm BETWEEN 2 AND 400
                   AND measured_at BETWEEN now()-interval '60 days' AND now()
                   GROUP BY 1,2''')).all()
        result=[]
        for offset in range(7):
            hour=target+timedelta(minutes=30*offset)
            scores=[]
            for i in range(1,5):
                sample=[float(v) for n,t,v in rows if n==i and t.hour==hour.hour and (t.weekday()<5)==(hour.weekday()<5)]
                scores.append(round(100*sum(sample)/len(sample)) if len(sample)>=3 else None)
            result.append(scores)
        return result if window else result[0]
    with open(path) as f:w=json.load(f)
    result=[[round(100*prob(w,features(p,ts+j*1800000))) for p in ['P1','P2','P3','P4']] for j in range(7)]
    return result if window else result[0]
@app.get('/health')
def health():
    return {'database':'connected','mqtt':'simulation'}
app.include_router(router)

if linked:
    @router.get('/recommendations/{ts}')
    def recommendations(ts:int,simulation:bool=False,authorization:str=Header(default='')):
        from app.forecasting import series
        with SessionLocal() as db:
            authenticate(db,authorization)
            check(0<ts<4102444800000)
            source,values,_=series(db,[ts+i*1800000 for i in range(7)],simulation)
            return dict(source=source,values=values)
