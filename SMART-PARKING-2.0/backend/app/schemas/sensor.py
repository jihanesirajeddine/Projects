from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict


class SensorReadingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    sensor_number: int
    distance_cm: Decimal | None
    detected: bool
    measured_at: datetime