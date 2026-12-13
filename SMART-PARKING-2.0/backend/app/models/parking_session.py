from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    Text,
    ForeignKey,
    Numeric,
    CheckConstraint,
    Index,
    func,
    text,
)

from datetime import datetime, timezone
from decimal import Decimal

from app.database import Base


ACTIVE_STATUSES = (
    "PENDING_ENTRY",
    "ACTIVE",
    "PAYMENT_PENDING",
)


class ParkingSession(Base):

    __tablename__ = "parking_sessions"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    reference = Column(
        String(40),
        unique=True,
        nullable=False,
        index=True
    )

    reservation_id = Column(
        Integer,
        ForeignKey(
            "reservations.id",
            ondelete="SET NULL"
        ),
        nullable=True,
        index=True
    )

    vehicle_plate = Column(
        String(30),
        nullable=True,
        index=True
    )

    place_code = Column(
        String(10),
        nullable=False
    )

    entry_source = Column(
        String(20),
        nullable=False
    )

    status = Column(
        String(25),
        nullable=False,
        default="PENDING_ENTRY",
        server_default="PENDING_ENTRY"
    )

    entry_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    entry_event_id = Column(
        String(100),
        unique=True,
        nullable=True
    )

    exit_requested_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    exit_at = Column(
        DateTime(timezone=True),
        nullable=True
    )

    exit_event_id = Column(
        String(100),
        unique=True,
        nullable=True
    )

    entry_rate = Column(Numeric(7,2))
    entry_grace = Column(Integer)
    amount_due = Column(
        Numeric(10, 2),
        nullable=True
    )

    amount_paid = Column(
        Numeric(10, 2),
        nullable=False,
        default=Decimal("0.00"),
        server_default="0.00"
    )

    payment_status = Column(
        String(20),
        nullable=False,
        default="UNPAID",
        server_default="UNPAID"
    )

    payment_reference = Column(
        String(100),
        nullable=True
    )

    vehicle_id = Column(
        Integer,
        ForeignKey(
            "vehicles.id",
            ondelete="SET NULL"
        ),
        nullable=True,
        index=True
    )

    notes = Column(
        Text,
        nullable=True
    )

    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=func.now()
    )

    __table_args__ = (

        CheckConstraint(
            "place_code IN ('P1', 'P2', 'P3', 'P4')",
            name="ck_session_place"
        ),

        CheckConstraint(
            "status IN ("
            "'PENDING_ENTRY', "
            "'ACTIVE', "
            "'PAYMENT_PENDING', "
            "'CLOSED', "
            "'DISPUTED'"
            ")",
            name="ck_session_status"
        ),

        CheckConstraint(
            "entry_source IN ("
            "'RESERVATION', "
            "'ANONYMOUS', "
            "'MANUAL'"
            ")",
            name="ck_session_source"
        ),

        CheckConstraint(
            "payment_status IN ("
            "'UNPAID', "
            "'PARTIAL', "
            "'PAID', "
            "'WAIVED'"
            ")",
            name="ck_session_payment_status"
        ),

        CheckConstraint(
            "amount_paid >= 0",
            name="ck_session_amount_paid"
        ),
        

        Index(
            "uq_unexited_session_per_place",
            "place_code",
            unique=True,
            postgresql_where=text(
                "exit_at IS NULL AND status IN ("
                "'PENDING_ENTRY', "
                "'ACTIVE', "
                "'PAYMENT_PENDING'"
                ")"
            )
        ),
    )

    @property
    def duration_minutes(self):

        if self.entry_at is None:
            return None

        end_time = (
            self.exit_at
            or datetime.now(timezone.utc)
        )

        return max(
            0,
            int(
                (
                    end_time - self.entry_at
                ).total_seconds() // 60
            )
        )

    @property
    def balance_due(self):

        if self.amount_due is None:
            return None

        return max(
            Decimal("0.00"),
            self.amount_due - self.amount_paid
        )