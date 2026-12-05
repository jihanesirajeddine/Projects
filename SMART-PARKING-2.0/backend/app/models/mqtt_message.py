
from sqlalchemy import Column, BigInteger, String, DateTime, func
from sqlalchemy.dialects.postgresql import JSONB
from app.database import Base


class MQTTMessage(Base):

    __tablename__ = "mqtt_messages"

    id = Column(BigInteger, primary_key=True, index=True)

    topic = Column(String(255), nullable=False)

    payload = Column(JSONB, nullable=False)

    received_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
