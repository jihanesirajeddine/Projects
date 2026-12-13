"""Read-only history for the dashboard, session confirmations and event log."""
import csv
from datetime import timezone
from io import StringIO
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Path, Query
from fastapi.responses import StreamingResponse
from pydantic import AwareDatetime, BaseModel
from sqlalchemy import String, cast, func, or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.parking_event import ParkingEvent as Event
from app.schemas.history import ParkingEventResponse

router = APIRouter(prefix="/api/v1/parking/history", tags=["History"])
CURRENT = ("P1", "P2", "P3", "P4")


class EventPage(BaseModel):
    snapshot: int
    total: int
    occupied: int
    freed: int
    places: list[str]
    items: list[ParkingEventResponse]


def newest(query):
    return query.order_by(Event.occurred_at.desc(), Event.id.desc())


@router.get("/", response_model=list[ParkingEventResponse])
def get_parking_history(
    limit: int = Query(50, ge=1, le=500),
    current_only: bool = False,
    db: Session = Depends(get_db),
):
    query = db.query(Event)
    if current_only:
        query = query.filter(Event.place_code.in_(CURRENT))
    return newest(query).limit(limit).all()


def filtered_events(
    db: Session = Depends(get_db),
    scope: Literal["current", "all", "archived"] = "current",
    place: str | None = Query(None, max_length=5),
    kind: Literal["occupied", "freed"] | None = None,
    q: str = Query("", max_length=80),
    start: AwareDatetime | None = None,
    end: AwareDatetime | None = None,
    snapshot: int | None = Query(None, ge=0, le=9223372036854775807),
):
    """End is exclusive. Keep the same upper ID across pages and CSV."""
    if start and end and start >= end:
        raise HTTPException(422, "Start must precede end.")
    if snapshot is None:
        snapshot = db.query(func.max(Event.id)).scalar() or 0
    query = db.query(Event).filter(Event.id <= snapshot)
    if scope == "current":
        query = query.filter(Event.place_code.in_(CURRENT))
    elif scope == "archived":
        query = query.filter(~Event.place_code.in_(CURRENT))
    if place:
        query = query.filter(Event.place_code == place.strip().upper())
    if kind:
        query = query.filter(Event.event_type == kind)
    if start:
        query = query.filter(Event.occurred_at >= start)
    if end:
        query = query.filter(Event.occurred_at < end)
    term = q.strip().lower()
    if term:
        event_term = "freed" if term in ("released", "release", "libérée") else term
        query = query.filter(or_(
            Event.place_code.icontains(term, autoescape=True),
            Event.event_type.icontains(event_term, autoescape=True),
            cast(Event.id, String) == term.removeprefix("#"),
        ))
    return query, snapshot


@router.get("/search", response_model=EventPage)
def search_history(
    page: int = Query(1, ge=1, le=100000000),
    size: int = Query(20, ge=1, le=100),
    selection=Depends(filtered_events),
    db: Session = Depends(get_db),
):
    query, snapshot = selection
    total, occupied, freed = query.with_entities(
        func.count(Event.id),
        func.count(Event.id).filter(Event.event_type == "occupied"),
        func.count(Event.id).filter(Event.event_type == "freed"),
    ).one()
    places = db.query(Event.place_code).filter(Event.id <= snapshot).distinct()
    return dict(snapshot=snapshot, total=total, occupied=occupied, freed=freed,
                places=sorted(set(CURRENT).union(code for code, in places)),
                items=newest(query).offset((page - 1) * size).limit(size).all())


def safe_cell(value):
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value


@router.get("/export.csv", response_class=StreamingResponse)
def export_history(selection=Depends(filtered_events)):
    query, _ = selection

    def generate():
        buf = StringIO(newline="")
        writer = csv.writer(buf, delimiter=";")
        writer.writerow(["Event ID", "Place", "Event", "Time (UTC)"])
        yield "\ufeff" + buf.getvalue()
        for event in newest(query).yield_per(500):
            buf.seek(0)
            buf.truncate()
            writer.writerow([event.id, safe_cell(event.place_code), safe_cell(event.event_type),
                             event.occurred_at.astimezone(timezone.utc).isoformat()])
            yield buf.getvalue()

    return StreamingResponse(generate(), media_type="text/csv",
                             headers={"Content-Disposition": 'attachment; filename="parking-history.csv"'})


@router.get("/{place_code}", response_model=list[ParkingEventResponse])
def get_place_history(
    place_code: str = Path(..., pattern=r"^[Pp][1-4]$"),
    limit: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
):
    query = db.query(Event).filter(Event.place_code == place_code.upper())
    return newest(query).limit(limit).all()
