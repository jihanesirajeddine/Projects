
from sqlalchemy import Column, BigInteger, String, DateTime, ForeignKey, func
from app.database import Base


class ParkingEvent(Base):

    __tablename__ = "parking_events"

    id = Column(BigInteger, primary_key=True, index=True)

    place_code = Column(
        String(5),
        ForeignKey("parking_places.place_code"),
        nullable=False
    )

    event_type = Column(String(15), nullable=False)

    occurred_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
