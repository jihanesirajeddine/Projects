from datetime import date, timedelta
from decimal import Decimal
from fastapi import HTTPException
from sqlalchemy import text

from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.security import staff
from app.models.parking_place import ParkingPlace
from app.schemas.statistics import ParkingStatisticsResponse


# ==========================================
# 1. CONFIGURATION DU PARKING
# ==========================================

EXPECTED_PLACES = 4

VALID_PLACE_CODES = [
    f"P{i}" for i in range(1, EXPECTED_PLACES + 1)
]


# ==========================================
# 2. ROUTER
# ==========================================

router = APIRouter(
    prefix="/api/v1/statistics",
    tags=["Statistics"]
)


# ==========================================
# 3. STATISTIQUES DU PARKING
# ==========================================

@router.get(
    "/",
    response_model=ParkingStatisticsResponse
)
def get_parking_statistics(
    db: Session = Depends(get_db)
):

    """Calculate current parking statistics."""

    # Récupérer uniquement les quatre places configurées
    places = (
        db.query(ParkingPlace)
        .filter(
            ParkingPlace.place_code.in_(VALID_PLACE_CODES)
        )
        .all()
    )

    # Capacité totale configurée
    total = EXPECTED_PLACES

    # Nombre de places occupées
    occupied = sum(
        1 for place in places
        if place.status == "occupied"
    )

    # Nombre de places libres
    free = sum(
        1 for place in places
        if place.status == "free"
    )

    # Dernière mise à jour des quatre places
    last_updated = (
        db.query(
            func.max(ParkingPlace.updated_at)
        )
        .filter(
            ParkingPlace.place_code.in_(VALID_PLACE_CODES)
        )
        .scalar()
    )

    # Calcul du taux d'occupation
    occupancy_rate = round(
        (occupied / total) * 100,
        2
    )

    # Construction de la réponse
    return ParkingStatisticsResponse(

        total_places=total,

        free_places=free,

        occupied_places=occupied,

        occupancy_rate=occupancy_rate,

        last_updated=last_updated
    )


# Historical reports use local calendar dates, with an exclusive upper bound.
REPORT_ZONE = "Africa/Casablanca"


@router.get("/report", dependencies=[Depends(staff)])
def get_report(start: date | None = None, end: date | None = None,
               db: Session = Depends(get_db)):
    end = end or db.scalar(text("SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Africa/Casablanca')::date"))
    if end < date(1900, 1, 1) or end >= date.max:
        raise HTTPException(422, "Invalid end date.")
    start = start or end - timedelta(days=29)
    count = (end - start).days + 1
    if not 1 <= count <= 366:
        raise HTTPException(422, "Choose between 1 and 366 days, in chronological order.")
    # PostgreSQL performs both boundary conversion and grouping with the same timezone rules.
    lo, hi = db.execute(text("""
        SELECT CAST(:first AS timestamp) AT TIME ZONE 'Africa/Casablanca',
               CAST(:after AS timestamp) AT TIME ZONE 'Africa/Casablanca'
    """), {"first": start, "after": end + timedelta(days=1)}).one()
    bounds = dict(lo=lo, hi=hi)

    def rows(sql):
        return db.execute(text(sql), bounds).mappings().all()

    days = {start + timedelta(days=i): dict(samples=0, occupied=0, sessions=0,
            revenue=Decimal("0.00"), reservations=0) for i in range(count)}
    hours = [[0, 0] for _ in range(24)]
    for r in rows("""
        SELECT (recorded_at AT TIME ZONE 'Africa/Casablanca')::date AS day,
               extract(hour from recorded_at AT TIME ZONE 'Africa/Casablanca')::int AS hr,
               count(*) AS samples, sum(occupied_places) AS occupied
        FROM parking_snapshots
        WHERE recorded_at >= :lo AND recorded_at < :hi AND total_places = 4
          AND occupied_places BETWEEN 0 AND 4 AND free_places + occupied_places = 4
        GROUP BY 1, 2
    """):
        days[r.day]["samples"] += r.samples
        days[r.day]["occupied"] += r.occupied
        hours[r.hr][0] += r.occupied
        hours[r.hr][1] += r.samples

    def rate(n, samples):
        return round(100 * n / (samples * EXPECTED_PLACES), 2) if samples else None

    for r in rows("""
        SELECT (entry_at AT TIME ZONE 'Africa/Casablanca')::date AS day, count(*) AS n
        FROM parking_sessions WHERE entry_at >= :lo AND entry_at < :hi GROUP BY 1
    """):
        days[r.day]["sessions"] = r.n
    duration = rows("""
        SELECT avg(extract(epoch FROM exit_at - entry_at)/60) AS minutes, count(*) AS n
        FROM parking_sessions
        WHERE exit_at >= :lo AND exit_at < :hi AND entry_at <= exit_at
    """)[0]
    bookings = dict.fromkeys(["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED", "EXPIRED"], 0)
    for r in rows("""
        SELECT (start_at AT TIME ZONE 'Africa/Casablanca')::date AS day, status, count(*) AS n
        FROM reservations WHERE start_at >= :lo AND start_at < :hi GROUP BY 1, 2
    """):
        bookings[r.status] += r.n
        days[r.day]["reservations"] += r.n
    methods = dict.fromkeys(["CASH", "CARD", "TRANSFER"], Decimal("0.00"))
    for r in rows("""
        SELECT (recorded_at AT TIME ZONE 'Africa/Casablanca')::date AS day, method, sum(amount) AS amount
        FROM parking_payments WHERE recorded_at >= :lo AND recorded_at < :hi GROUP BY 1, 2
    """):
        methods[r.method] += r.amount
        days[r.day]["revenue"] += r.amount
    spaces = dict.fromkeys(VALID_PLACE_CODES, 0)
    for r in rows("""
        SELECT place_code, count(*) AS n FROM parking_events
        WHERE occurred_at >= :lo AND occurred_at < :hi AND event_type = 'occupied'
        GROUP BY place_code
    """):
        if r.place_code in spaces:
            spaces[r.place_code] = r.n

    monthly = {}
    daily = []
    for day, item in days.items():
        month = day.strftime("%Y-%m")
        monthly[month] = monthly.get(month, Decimal("0.00")) + item["revenue"]
        daily.append(dict(day=day, occupancy=rate(item["occupied"], item["samples"]),
                          **{k: v for k, v in item.items() if k != "occupied"}))
    samples = sum(n for _, n in hours)
    return dict(start=start, end=end, timezone=REPORT_ZONE,
                samples=samples, occupancy=rate(sum(n for n, _ in hours), samples),
                sessions=sum(d["sessions"] for d in daily), exits=duration.n,
                minutes=round(float(duration.minutes), 1) if duration.n else None,
                revenue=sum(methods.values()), daily=daily, monthly=monthly,
                hourly=[dict(hour=i, samples=n, occupancy=rate(val, n))
                        for i, (val, n) in enumerate(hours)],
                bookings=bookings, methods=methods, spaces=spaces)
