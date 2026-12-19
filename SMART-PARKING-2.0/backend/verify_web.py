"""Integration suite in a new temporary PostgreSQL schema. Roll back every change."""
from uuid import uuid4
from datetime import datetime, timezone, timedelta
import secrets
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker
from fastapi.testclient import TestClient
from app.main import app
from app.database import engine, get_db
from app.services import alert_service
from app.security import password_hash
from setup_web import install, bootstrap

def verify(conn):
    conn.exec_driver_sql("SET LOCAL search_path TO test_sp_"+suffix)
    bootstrap(conn)
    install(conn)
    install(conn)
    conn.exec_driver_sql("UPDATE site_settings SET hourly_rate=5")
    conn.exec_driver_sql("INSERT INTO parking_places(place_code,status) VALUES ('P1','free'),('P2','free'),('P3','free'),('P4','free')")
    factory=sessionmaker(bind=conn,join_transaction_mode="create_savepoint",autoflush=False)
    def local_db():
        with factory() as db:
            yield db
    app.dependency_overrides[get_db]=local_db
    alert_service.SessionLocal=factory
    pwd=secrets.token_urlsafe(22)
    conn.execute(text("INSERT INTO web_users(username,password_hash,role) VALUES ('admin',:p,'admin')"),
                 {"p":password_hash(pwd)})
    def client():
        return TestClient(app,base_url="https://testserver",headers={"X-Parking-Client":"web"})
    c=client()
    def call(verb,path,expected=200,**data):
        r=c.request(verb,"/api/v1/"+path,json=data or None)
        assert r.status_code==expected,(path,r.status_code,r.text[:300])
        return r.json()
    assert c.get('/api/v1/vehicles/').status_code==401
    assert TestClient(app).post('/api/v1/auth/login').status_code==403
    call('POST','auth/login',401,username='admin',password='invalid')
    call('POST','auth/login',username='admin',password=pwd)
    call('PATCH','auth/users/1',409,role='admin',active=False)
    for role in ['viewer','operator']:
        call('POST','auth/users',201,role=role,username=role,password=pwd)
    site=call("GET","settings/")["site"]
    call("PUT","settings/",422,**dict(site,hourly_rate=0))
    call("PUT","settings/",**dict(site,max_booking_hours=3))
    call("PUT","settings/",409,**site)
    viewer=client()
    assert viewer.post('/api/v1/auth/login',json=dict(username='viewer',password=pwd)).status_code==200
    assert viewer.get('/api/v1/payments/').status_code==403
    assert viewer.get('/api/v1/statistics/report').status_code==403
    assert viewer.get('/api/v1/parking/status').status_code==200
    assert viewer.put('/api/v1/settings/',json=site).status_code==403
    assert viewer.post('/api/v1/barriers/mode',json={'mode':'AUTO'}).status_code==403
    call("POST","vehicles/",201,plate_number="WEB 01")
    now=datetime.now(timezone.utc)
    booking=dict(customer_name="Demo Client",customer_phone="00000000",vehicle_plate="WEB 01",
                 place_code="P1",start_at=(now+timedelta(minutes=1)).isoformat(),
                 end_at=(now+timedelta(hours=2)).isoformat())
    call("POST","reservations/",422,**dict(booking,end_at=(now+timedelta(hours=5)).isoformat()))
    call("POST","reservations/",201,**booking)
    call("POST","reservations/",409,**booking)
    call("PATCH","reservations/1/status",status="CONFIRMED")
    conn.exec_driver_sql("UPDATE reservations SET start_at=now()-interval '1 minute'")
    call("POST","sessions/",201,place_code="P1",entry_source="RESERVATION",reservation_id=1)
    def change(state,kind):
        conn.execute(text("UPDATE parking_places SET status=:s WHERE place_code='P1'"),{"s":state})
        return str(conn.scalar(text("INSERT INTO parking_events(place_code,event_type,occurred_at) VALUES ('P1',:k,clock_timestamp()) RETURNING id"),{"k":kind}))
    eid=change("occupied","occupied")
    call("POST","sessions/1/entry-confirmation",409,event_id="999")
    call("POST","sessions/1/entry-confirmation",event_id=eid)
    site=call("GET","settings/")["site"]
    call("PUT","settings/",**dict(site,hourly_rate=12,grace_minutes=10))
    call("POST","sessions/1/exit-request")
    xid=change("free","freed")
    result=call("POST","sessions/1/exit-confirmation",event_id=xid)
    assert float(result["amount_due"])==5
    state={"mqtt_connected":False,"device_online":False}
    from app.config import settings
    settings.MQTT_ENABLED=True
    alert_service.get_barrier_status=lambda:state
    clock=[0]
    alert_service.monotonic=lambda:clock[0]
    alert_service.scan()
    alert_service.scan()
    stats=call("GET","alerts/summary")
    assert stats["active"]==2,stats
    call("PATCH","alerts/read-all?through_id="+str(stats['latest_id']))
    assert call("GET","alerts/summary")['unread']==0
    assert viewer.get('/api/v1/alerts/summary').json()['unread']==1
    state.update(mqtt_connected=True,device_online=True)
    alert_service.scan()
    clock[0]=31
    alert_service.scan()
    assert call("GET","alerts/summary")["active"]==1
    assert viewer.get("/api/v1/alerts/summary").json()["unread"]==0
    clock[0]=61
    alert_service.scan()
    assert call("GET","alerts/summary")["active"]==2
    assert call("GET","alerts/?view=active")["items"][0]["source"]=="S1, S2, S3, S4, S5, S6"
    settings.MQTT_ENABLED=False
    pay=dict(session_id=1,receipt_id=str(uuid4()),method="CASH",amount="2",expected_balance="5")
    receipt=call("POST","payments/",**pay)
    assert call("POST","payments/",**pay)==receipt
    call("POST","payments/",**dict(pay,receipt_id=str(uuid4()),amount="3",expected_balance="3"))
    assert call("GET","sessions/1")['status']=="CLOSED"
    call("POST","sessions/",201,place_code="P1",entry_source="ANONYMOUS")
    call("POST","sessions/2/entry-confirmation",event_id=change("occupied","occupied"))
    call("POST","sessions/2/exit-request")
    assert call("POST","sessions/2/exit-confirmation",event_id=change("free","freed"))["payment_status"]=="WAIVED"
    assert float(call("GET","statistics/report")['revenue'])==5
    assert call("GET","parking/history/search")['total']==4
    assert call("GET","vehicles/1/sessions")['total_sessions']==1
    call("PATCH","auth/users/2",role="viewer",active=False)
    assert viewer.get("/api/v1/auth/me").status_code==401
    from app.services import mqtt_service
    from types import SimpleNamespace
    from unittest.mock import patch
    import json
    mqtt_service.SessionLocal=factory
    def emit(topic,payload,retained=False):
        mqtt_service.on_message(None,None,SimpleNamespace(topic="smartparking2/demo/"+topic,
            payload=json.dumps(payload).encode(),retain=retained))
    with patch.object(mqtt_service,"mqtt_client",SimpleNamespace(is_connected=lambda:True)), \
         patch.object(mqtt_service.settings,"MQTT_BROKER","broker.hivemq.com"):
        emit("parking/status",{"places":{"P1":"free","P2":"occupied","P3":"free","P4":"occupied"}})
        assert call("GET","parking/status")["occupied_places"]==2
        emit("sensors/all",{"distances":[403.6,2.1,403.6,2.1,100.9,403.6]})
        assert len(call("GET","sensors/latest"))==6
        gate=dict(mode="AUTO",entry="CLOSED",exit="CLOSED")
        emit("barriers/status",gate,True)
        assert not call("GET","barriers/status")["device_online"]
        emit("barriers/status",gate)
        assert call("GET","barriers/status")["device_online"]
        call("POST","barriers/mode",403,mode="MANUAL")
        emit("system/availability","offline")
        assert not call("GET","barriers/status")["device_online"]
    call("POST","auth/logout")
    call("GET","auth/me",401)
    print("PASS: roles, authentication, settings, reservations, sessions, payments, alerts, reports and simulated MQTT")

if __name__=="__main__":
    if not __debug__:
        raise SystemExit("Run without -O")
    suffix=uuid4().hex
    with engine.connect() as conn:
        tx=conn.begin()
        try:
            conn.exec_driver_sql("CREATE SCHEMA test_sp_"+suffix)
            verify(conn)
        finally:
            tx.rollback()
