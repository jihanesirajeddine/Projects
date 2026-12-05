from datetime import datetime

from pydantic import BaseModel, ConfigDict


class ParkingStatisticsResponse(BaseModel):
    total_places: int
    free_places: int
    occupied_places: int
    occupancy_rate: float
    last_updated: datetime | None = None