
from sqlalchemy import Column, Integer, String, DateTime, func
from app.database import Base


class ParkingPlace(Base):

    __tablename__ = "parking_places"

    id = Column(Integer, primary_key=True, index=True)

    place_code = Column(String(5), unique=True, nullable=False)

    status = Column(String(15), nullable=False, default="unknown")

    last_changed_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )

    updated_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
