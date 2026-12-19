"""Initialisation additive après setup_web.py, depuis backend/."""
from pathlib import Path
import secrets
from dotenv import dotenv_values, set_key
from sqlalchemy import text

if __name__ == '__main__':
    path=Path('.env')
    if not path.is_file():
        raise SystemExit('Créez backend/.env avec les paramètres PostgreSQL.')
    if not dotenv_values(path).get('PARK_SECRET'):
        set_key(str(path),'PARK_SECRET',secrets.token_hex(48))
    from app.database import engine
    from app.mobile_api import Base
    with engine.begin() as db:
        db.execute(text('SELECT hourly_rate FROM site_settings WHERE id=1')).one()
        db.execute(text('SELECT reference FROM reservations LIMIT 0'))
        Base.metadata.create_all(db)
        path=Path(__file__).resolve().parents[1]/'database/migrations/007_sync.sql'
        db.exec_driver_sql(path.read_text(encoding='utf8'))
        db.exec_driver_sql(path.with_name("008_status.sql").read_text(encoding="utf8"))
        for code in ('P1','P2','P3','P4'):
            if db.scalar(text("SELECT id FROM parking_places WHERE place_code=:p"),{"p":code}):
                continue
            db.execute(text("""INSERT INTO parking_places(place_code,status)
                VALUES (:code,'unknown') ON CONFLICT (place_code) DO NOTHING"""),{'code':code})
    print('Tables mobiles et places P1 à P4 prêtes.')
