from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class ParkingPlaceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    place_code: str
    status: Literal["free", "occupied", "unknown"]
    last_changed_at: datetime
    updated_at: datetime


class ParkingStatusResponse(BaseModel):
    total_places: int
    free_places: int
    occupied_places: int
    places: list[ParkingPlaceResponse]