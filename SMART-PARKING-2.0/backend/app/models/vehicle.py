from sqlalchemy import (
    Column,
    Integer,
    String,
    DateTime,
    Index,
    func,
)

from app.database import Base


class Vehicle(Base):

    __tablename__ = "vehicles"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    # Optional owner for registered drivers
    user_id = Column(
        Integer,
        nullable=True,
        index=True
    )

    # Normalized registration plate
    plate_number = Column(
        String(30),
        nullable=False,
        unique=True,
        index=True
    )

    brand = Column(
        String(80),
        nullable=True
    )

    model = Column(
        String(80),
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

        Index(
            "ix_vehicles_brand_model",
            "brand",
            "model"
        ),

    )