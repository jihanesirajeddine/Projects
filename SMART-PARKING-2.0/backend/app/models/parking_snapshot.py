
from sqlalchemy import Column, BigInteger, Integer, DateTime, func
from app.database import Base


class ParkingSnapshot(Base):

    __tablename__ = "parking_snapshots"

    id = Column(BigInteger, primary_key=True, index=True)

    total_places = Column(
        Integer,
        nullable=False,
        default=4
    )

    free_places = Column(Integer, nullable=False)

    occupied_places = Column(Integer, nullable=False)

    recorded_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
