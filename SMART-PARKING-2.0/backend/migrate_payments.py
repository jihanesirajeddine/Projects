"""Apply migration 004 using the backend's configured PostgreSQL database."""
from pathlib import Path
from app.database import engine

if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "database/migrations/004_payments.sql"
    with engine.begin() as db:
        db.exec_driver_sql(path.read_text(encoding="utf-8"))
    print("Migration 004 OK")
