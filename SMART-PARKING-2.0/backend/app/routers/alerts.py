from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database import get_db
from app.services import alert_service

router = APIRouter(prefix="/api/v1/alerts", tags=["Alerts"])


@router.get("/summary")
def summary(db: Session = Depends(get_db)):
    counts = db.execute(text("""
        SELECT count(*) FILTER (WHERE read_at IS NULL) AS unread,
               count(*) FILTER (WHERE resolved_at IS NULL) AS active,
               count(*) FILTER (WHERE resolved_at IS NULL AND severity='critical') AS critical,
               count(*) FILTER (WHERE resolved_at IS NOT NULL) AS resolved,
               coalesce(max(id),0) AS latest_id
        FROM parking_alerts
    """)).mappings().one()
    stamp = alert_service.last_scan
    return dict(counts, last_scan=stamp,
                monitoring=bool(stamp and (datetime.now(timezone.utc)-stamp).total_seconds() < 20))


@router.get("/")
def alerts(view: Literal["all","active","critical","resolved","unread"] = "all",
           page: int = Query(1, ge=1, le=10000000),
           size: int = Query(20, ge=1, le=100),
           db: Session = Depends(get_db)):
    condition = {
        "all": "true", "active": "resolved_at IS NULL",
        "critical": "resolved_at IS NULL AND severity='critical'",
        "resolved": "resolved_at IS NOT NULL", "unread": "read_at IS NULL",
    }[view]
    total = db.scalar(text("SELECT count(*) FROM parking_alerts WHERE " + condition))
    items = db.execute(text(f"""
        SELECT id, kind, severity, source, title, description, created_at, read_at, resolved_at
        FROM parking_alerts WHERE {condition}
        ORDER BY (resolved_at IS NULL) DESC, id DESC LIMIT :size OFFSET :offset
    """), {"size": size, "offset": (page-1)*size}).mappings().all()
    return {"total": total, "items": [dict(item) for item in items]}


@router.patch("/read-all")
def mark_all(through_id: int = Query(ge=0, le=9223372036854775807), db: Session = Depends(get_db)):
    result = db.execute(text("""
        UPDATE parking_alerts SET read_at=clock_timestamp()
        WHERE read_at IS NULL AND id <= :last
    """), {"last": through_id})
    db.commit()
    return {"updated": result.rowcount}


@router.patch("/{alert_id}/read")
def mark_read(alert_id: int, db: Session = Depends(get_db)):
    stamp = db.scalar(text("""
        UPDATE parking_alerts SET read_at=coalesce(read_at,clock_timestamp())
        WHERE id=:id RETURNING read_at
    """), {"id": alert_id})
    if not stamp:
        raise HTTPException(404, "Alert not found.")
    db.commit()
    return {"id": alert_id, "read_at": stamp}
