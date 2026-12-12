
from datetime import datetime
from typing import Literal

from pydantic import BaseModel


BarrierMode = Literal["AUTO", "MANUAL"]
BarrierAction = Literal["OPEN", "CLOSE"]
BarrierPosition = Literal["OPEN", "CLOSED"]


class BarrierModeRequest(BaseModel):
    mode: BarrierMode


class BarrierCommandRequest(BaseModel):
    action: BarrierAction


class BarrierStatusResponse(BaseModel):
    mqtt_connected: bool
    device_online: bool
    mode: BarrierMode | None = None
    entry: BarrierPosition | None = None
    exit: BarrierPosition | None = None
    updated_at: datetime | None = None
    stale: bool = True
