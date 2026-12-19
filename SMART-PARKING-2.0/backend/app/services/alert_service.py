"""One monitoring loop for the single FastAPI process owning the MQTT client."""
import logging
from time import monotonic
_pending, _recovering = {}, {}
from datetime import datetime, timezone
from threading import Event, Thread
from sqlalchemy import text
from app.database import SessionLocal
from app.services.barrier_service import get_barrier_status

log = logging.getLogger(__name__)
last_scan = None
_worker = None
_stop = Event()


def scan():
    global last_scan
    with SessionLocal.begin() as db:
        if not db.scalar(text("SELECT pg_try_advisory_xact_lock(702005)")):
            return
        active = {row.incident_key: row.id for row in db.execute(text(
            "SELECT id, incident_key FROM parking_alerts WHERE resolved_at IS NULL"
        ))}
        keep = set()
        now = monotonic()

        def report(key, kind, severity, source, title, description):
            keep.add(key)
            _recovering.pop(key,None)
            if key not in active:
                delay = {"sensor":60,"device":30,"capacity":30}.get(kind,0)
                if now-_pending.setdefault(key,now)<delay: return
                _pending.pop(key,None)
                db.execute(text("""
                    INSERT INTO parking_alerts(incident_key, kind, severity, source, title, description)
                    VALUES (:key,:kind,:severity,:source,:title,:description)
                """), dict(key=key, kind=kind, severity=severity, source=source,
                           title=title, description=description))

        options = db.execute(text("SELECT sensor_seconds,payment_minutes FROM site_settings WHERE id=1")).one()
        state = get_barrier_status()
        from app.config import settings
        if not settings.MQTT_ENABLED:
            state["device_online"]=False
        elif not state["mqtt_connected"]:
            report("mqtt", "mqtt", "critical", "MQTT", "Broker disconnected",
                   "Check the broker and backend connection. Device status is unavailable.")
            if "device" in active:
                keep.add("device")
        elif not state["device_online"]:
            report("device", "device", "critical", "ESP32", "Controller signal missing",
                   "No fresh barrier status within 10 seconds. Check the controller and MQTT topics.")

        if not state["device_online"]:
            # Unknown conditions cannot prove a recovery or a new sensor failure.
            keep.update(k for k in active if k.startswith("sensor:") or k == "full")
        else:
            missing = db.scalars(text("""
                SELECT n FROM generate_series(1,6) AS n
                WHERE NOT EXISTS (
                    SELECT 1 FROM sensor_readings WHERE sensor_number=n AND distance_cm BETWEEN 2 AND 400
                    AND measured_at BETWEEN now()-make_interval(secs => :seconds) AND now()
                )
            """), {"seconds": options.sensor_seconds}).all()
            if missing:
                names = ", ".join(f"S{n}" for n in sorted(missing))
                message = f"{names} · No valid reading (2–400 cm) for at least {options.sensor_seconds} s. Check power, alignment and wiring."
                report("sensor:group", "sensor", "warning", names, "Check ultrasonic sensors", message)
                if "sensor:group" in active:
                    db.execute(text("UPDATE parking_alerts SET source=:s, description=:d WHERE id=:id AND source<>:s"),dict(s=names,d=message,id=active["sensor:group"]))
            places = db.scalars(text("""
                SELECT status FROM parking_places WHERE place_code IN ('P1','P2','P3','P4')
                AND updated_at BETWEEN now()-interval '15 seconds' AND now()
            """)).all()
            if len(places) == 4 and all(s == "occupied" for s in places):
                report("full", "capacity", "warning", "P1–P4", "Parking full",
                       "All four monitored spaces are occupied.")
            elif "full" in active and "free" not in places:
                keep.add("full")

        for row in db.execute(text("""
            SELECT id, reference FROM parking_sessions
            WHERE status='PAYMENT_PENDING' AND exit_at IS NOT NULL
            AND payment_status IN ('UNPAID','PARTIAL')
            AND exit_at <= statement_timestamp()-make_interval(mins => :delay)
        """), {"delay":options.payment_minutes}):
            report(f"payment:{row.id}", "payment", "warning", row.reference,
                   "Payment outstanding", "Exit confirmed. Review the balance in Payments.")

        for key in set(_pending)-keep: _pending.pop(key,None)
        for key, alert_id in active.items():
            if key in keep: _recovering.pop(key,None)
            else:
                if not key.startswith("payment:") and now-_recovering.setdefault(key,now)<30: continue
                _recovering.pop(key,None)
                db.execute(text("UPDATE parking_alerts SET resolved_at=clock_timestamp() WHERE id=:id"),
                           {"id": alert_id})
    last_scan = datetime.now(timezone.utc)


def _monitor():
    # Give the controller a chance to reconnect before opening incidents.
    if _stop.wait(15):
        return
    while not _stop.is_set():
        try:
            scan()
        except Exception:
            log.exception("Alert scan failed. Verify migration 005 and database availability.")
        _stop.wait(5)


def start_monitor():
    global _worker
    if _worker and _worker.is_alive():
        return
    _stop.clear()
    _worker = Thread(target=_monitor, daemon=True, name="parking-alerts")
    _worker.start()


def stop_monitor():
    _stop.set()
    if _worker:
        _worker.join(timeout=5)
