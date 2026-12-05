
from sqlalchemy import Column, BigInteger, SmallInteger, Numeric, Boolean, DateTime, func
from app.database import Base


class SensorReading(Base):

    __tablename__ = "sensor_readings"

    id = Column(BigInteger, primary_key=True, index=True)

    sensor_number = Column(SmallInteger, nullable=False)

    distance_cm = Column(Numeric(7, 2), nullable=True)

    detected = Column(Boolean, nullable=False)

    measured_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
