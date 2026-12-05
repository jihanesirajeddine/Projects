from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ParkingEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    place_code: str
    event_type: str
    occurred_at: datetime