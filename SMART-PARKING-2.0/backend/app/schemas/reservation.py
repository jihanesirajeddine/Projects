from typing import Literal
from datetime import datetime
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


ReservationStatus = Literal[
    "PENDING",
    "CONFIRMED",
    "CANCELLED",
    "COMPLETED",
    "EXPIRED",
]

PlaceCode = Literal["P1", "P2", "P3", "P4"]


class ReservationCreate(BaseModel):

    customer_name: str = Field(
        min_length=2,
        max_length=120
    )

    customer_phone: str = Field(
        min_length=6,
        max_length=30
    )

    vehicle_plate: str = Field(
        min_length=2,
        max_length=30
    )

    place_code: PlaceCode

    start_at: datetime

    end_at: datetime

    notes: str | None = Field(
        default=None,
        max_length=1000
    )

    @field_validator("customer_name", "customer_phone")
    @classmethod
    def clean_text(cls, value):
        return value.strip()

    @field_validator("vehicle_plate")
    @classmethod
    def normalize_plate(cls, value):
        return value.strip().upper()

    @field_validator("start_at", "end_at")
    @classmethod
    def require_timezone(cls, value):
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Timezone information is required.")
        return value

    @model_validator(mode="after")
    def validate_period(self):

        if self.end_at <= self.start_at:
            raise ValueError(
                "End date must be after start date."
            )

        return self


class ReservationStatusUpdate(BaseModel):

    status: ReservationStatus


class BookingChoice(BaseModel):
    method: Literal["test","onsite","paypal","stripe","stripe_ok","paypal_ok"]
    cents: int
    receipt: str

class ReservationResponse(BaseModel):
    mobile_choice: BookingChoice | None = None

    model_config = ConfigDict(from_attributes=True)

    id: int

    reference: str

    customer_name: str

    customer_phone: str

    vehicle_plate: str

    place_code: str

    start_at: datetime

    end_at: datetime

    status: ReservationStatus

    notes: str | None

    created_at: datetime

    updated_at: datetime