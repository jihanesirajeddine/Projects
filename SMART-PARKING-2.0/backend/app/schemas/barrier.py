from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


BarrierPosition = Literal["entry", "exit"]
BarrierAction = Literal["OPEN", "CLOSE"]
BarrierMode = Literal["AUTO", "MANUAL"]
BarrierState = Literal["OPEN", "CLOSED", "UNKNOWN"]


class BarrierStatusResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    entry: BarrierState
    exit: BarrierState
    mode: Literal["AUTO", "MANUAL", "UNKNOWN"]
    mqtt_connected: bool
    device_online: bool
    stale: bool
    last_updated: datetime | None = None


class BarrierCommandRequest(BaseModel):
    barrier: BarrierPosition
    action: BarrierAction


class BarrierModeRequest(BaseModel):
    mode: BarrierMode


class BarrierActionResponse(BaseModel):
    published: bool
    message: str
    topic: str
    payload: dict