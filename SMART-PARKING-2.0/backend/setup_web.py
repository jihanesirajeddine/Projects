"""Apply 006 after 005. Never reset an existing account on rerun."""
from pathlib import Path
from getpass import getpass
from sqlalchemy import text
from app.database import engine
from app.config import settings
from app.security import password_hash

def install(db):
    from app.mobile_api import Base as MobileBase
    MobileBase.metadata.create_all(db)
    path=Path(__file__).resolve().parents[1]/"database/migrations/006_web.sql"
    db.exec_driver_sql(path.read_text(encoding="utf-8"))
    db.execute(text("INSERT INTO site_settings(id,hourly_rate) VALUES(1,:rate) ON CONFLICT DO NOTHING"),
               {"rate":settings.HOURLY_RATE_DH})
    db.execute(text("""UPDATE parking_sessions SET entry_rate=:rate,entry_grace=0
        WHERE entry_at IS NOT NULL AND entry_rate IS NULL AND amount_due IS NULL"""),
               {"rate":settings.HOURLY_RATE_DH})

def bootstrap(db):
    from sqlalchemy import inspect
    from app.database import Base
    from app.models import ParkingPlace, ParkingEvent, ParkingSnapshot, SensorReading, MQTTMessage
    if inspect(db).get_table_names():
        raise SystemExit("Le schema doit etre vide pour --fresh.")
    Base.metadata.create_all(db,tables=[m.__table__ for m in
        [ParkingPlace,ParkingEvent,ParkingSnapshot,SensorReading,MQTTMessage]])
    folder=Path(__file__).resolve().parents[1]/"database/migrations"
    for n in range(1,6):
        path, = folder.glob(f"{n:03d}_*.sql")
        db.exec_driver_sql(path.read_text(encoding="utf-8-sig"))


if __name__=="__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("--fresh",action="store_true",help="Only for a new empty PostgreSQL schema")
    options=parser.parse_args()
    with engine.begin() as db:
        if options.fresh:
            bootstrap(db)
        install(db)
        if not db.scalar(text("SELECT count(*) FROM web_users WHERE active AND role='admin'")):
            password=getpass("Mot de passe initial pour admin (12-128 caracteres) : ")
            if not password.strip() or not 12<=len(password)<=128 or password!=getpass("Confirmer : "):
                raise SystemExit("Saisie invalide ou differente. Migration annulee.")
            uid=db.scalar(text("""INSERT INTO web_users(username,password_hash,role)
                    VALUES ('admin',:h,'admin') RETURNING id"""),{"h":password_hash(password)})
            db.execute(text("""INSERT INTO alert_reads(user_id,alert_id,read_at)
                SELECT :uid,id,read_at FROM parking_alerts WHERE read_at IS NOT NULL"""),{"uid":uid})
    print("Migration 006 OK")
