from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    Text,
    CheckConstraint,
    Index,
    func,
)

from app.database import Base


class Reservation(Base):

    __tablename__ = "reservations"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    reference = Column(
        String(30),
        unique=True,
        nullable=False,
        index=True
    )

    customer_name = Column(
        String(120),
        nullable=False
    )

    customer_phone = Column(
        String(30),
        nullable=False
    )

    vehicle_plate = Column(
        String(30),
        nullable=False,
        index=True
    )

    place_code = Column(
        String(10),
        nullable=False
    )

    start_at = Column(
        DateTime(timezone=True),
        nullable=False
    )

    end_at = Column(
        DateTime(timezone=True),
        nullable=False
    )

    status = Column(
        String(20),
        nullable=False,
        default="PENDING",
        server_default="PENDING"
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
            name="ck_reservation_place"
        ),

        CheckConstraint(
            "start_at < end_at",
            name="ck_reservation_time"
        ),

        CheckConstraint(
            "status IN ('PENDING', 'CONFIRMED', "
            "'CANCELLED', 'COMPLETED', 'EXPIRED')",
            name="ck_reservation_status"
        ),

        Index(
            "ix_reservation_place_dates",
            "place_code",
            "start_at",
            "end_at"
        ),
    )