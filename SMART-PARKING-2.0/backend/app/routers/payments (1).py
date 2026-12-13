"""Manual cashier ledger. No bank or payment-provider calls."""
from datetime import datetime, timezone, timedelta
from decimal import Decimal
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models.parking_session import ParkingSession
from app.models.reservation import Reservation

router = APIRouter(prefix="/api/v1/payments", tags=["Payments"])


class Payment(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    receipt_id: UUID
    session_id: int = Field(gt=0)
    method: Literal["CASH", "CARD", "TRANSFER"]
    external_ref: str | None = Field(default=None, max_length=100)
    amount: Decimal = Field(gt=0, max_digits=10, decimal_places=2)
    expected_balance: Decimal = Field(gt=0, max_digits=10, decimal_places=2)


def charge(row):
    if row.amount_due is not None:
        return row.amount_due
    if not row.entry_at or not row.exit_at or row.exit_at < row.entry_at:
        raise HTTPException(409, "Review the session timestamps before billing.")
    duration = row.exit_at - row.entry_at
    grace = getattr(row, "entry_grace", None) or 0
    if grace and duration <= timedelta(minutes=grace):
        return Decimal("0.00")
    hours, remainder = divmod(duration, timedelta(hours=1))
    total = max(1, hours + bool(remainder)) * (getattr(row, "entry_rate", None) or settings.HOURLY_RATE_DH)
    if total > Decimal("99999999.99"):
        raise HTTPException(409, "Charge exceeds the supported amount.")
    return total.quantize(Decimal("0.01"))


RECEIPTS = """
SELECT p.*, s.reference, s.vehicle_plate, s.place_code, s.entry_at, s.exit_at,
       r.customer_name, r.reference AS booking
FROM parking_payments p JOIN parking_sessions s ON s.id=p.session_id
LEFT JOIN reservations r ON r.id=s.reservation_id
"""


def receipt(db, key):
    return db.execute(text(RECEIPTS + " WHERE p.receipt_id=:key"), {"key": key}).mappings().first()


@router.get("/")
def overview(db: Session = Depends(get_db)):
    pending = db.query(ParkingSession, Reservation).outerjoin(
        Reservation, Reservation.id == ParkingSession.reservation_id
    ).filter(ParkingSession.status == "PAYMENT_PENDING").order_by(ParkingSession.id.desc())
    items = []
    for s, r in pending:
        due = charge(s) if s.exit_at and s.entry_at and s.exit_at >= s.entry_at else None
        items.append(dict(session_id=s.id, reference=s.reference, vehicle_plate=s.vehicle_plate,
                          place_code=s.place_code, customer_name=r.customer_name if r else None,
                          booking=r.reference if r else None, entry_at=s.entry_at, exit_at=s.exit_at,
                          total_due=due, paid_after=s.amount_paid,
                          balance=due - s.amount_paid if due is not None else None))
    rows = db.execute(text(RECEIPTS + " ORDER BY p.recorded_at DESC")).mappings().all()
    return {"hourly_rate": db.scalar(text("SELECT hourly_rate FROM site_settings WHERE id=1")), "pending": items,
            "receipts": [dict(row) for row in rows]}


@router.get("/{receipt_id}")
def read_receipt(receipt_id: UUID, db: Session = Depends(get_db)):
    row = receipt(db, receipt_id)
    if not row:
        raise HTTPException(404, "Receipt not found.")
    return dict(row)


@router.post("/")
def record(payment: Payment, db: Session = Depends(get_db)):
    ref = payment.external_ref or None
    if payment.method != "CASH" and not ref:
        raise HTTPException(422, "Enter the reference from the external terminal or bank.")
    s = db.query(ParkingSession).filter_by(id=payment.session_id).with_for_update().first()
    if not s:
        raise HTTPException(404, "Session not found.")
    previous = receipt(db, payment.receipt_id)
    if previous:
        if (previous.session_id, previous.method, previous.external_ref, previous.amount) != (
            s.id, payment.method, ref, payment.amount
        ):
            raise HTTPException(409, "Receipt identifier already used.")
        return dict(previous)
    if s.status != "PAYMENT_PENDING" or not s.exit_at:
        raise HTTPException(409, "Confirm exit first or check whether the session is closed.")
    due = charge(s)
    balance = due - s.amount_paid
    if payment.expected_balance != balance or payment.amount > balance:
        raise HTTPException(409, "Balance changed or amount too high. Refresh before retrying.")
    s.amount_due = due
    s.amount_paid += payment.amount
    s.payment_status = "PAID" if s.amount_paid == due else "PARTIAL"
    if s.payment_status == "PAID":
        s.status = "CLOSED"
    s.payment_reference = str(payment.receipt_id)
    s.updated_at = datetime.now(timezone.utc)
    try:
        db.execute(text("""
            INSERT INTO parking_payments
            (receipt_id,session_id,method,external_ref,amount,total_due,paid_after)
            VALUES (:key,:sid,:method,:ref,:amount,:due,:paid)
        """), dict(key=payment.receipt_id, sid=s.id, method=payment.method,
                   ref=ref, amount=payment.amount, due=due, paid=s.amount_paid))
        result = dict(receipt(db, payment.receipt_id))
        db.commit()
        return result
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Receipt or external reference already recorded.") from exc
