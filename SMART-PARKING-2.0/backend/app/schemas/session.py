
from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)


# ==========================================
# 1. ENUMERATIONS
# ==========================================

SessionStatus = Literal[
    "PENDING_ENTRY",
    "ACTIVE",
    "PAYMENT_PENDING",
    "CLOSED",
    "DISPUTED",
]

PaymentStatus = Literal[
    "UNPAID",
    "PARTIAL",
    "PAID",
    "WAIVED",
]

EntrySource = Literal[
    "RESERVATION",
    "ANONYMOUS",
    "MANUAL",
]


# ==========================================
# 2. SESSION CREATION
# ==========================================

class SessionCreate(BaseModel):

    reservation_id: int | None = Field(
        default=None,
        gt=0
    )

    vehicle_plate: str | None = Field(
        default=None,
        max_length=30
    )

    place_code: Literal[
        "P1", "P2", "P3", "P4"
    ]

    entry_source: EntrySource

    notes: str | None = Field(
        default=None,
        max_length=1000
    )

    @field_validator("vehicle_plate")
    @classmethod
    def normalize_plate(cls, value):

        if value is None:
            return None

        normalized = " ".join(
            value.strip().upper().split()
        )

        if not normalized:
            return None

        return normalized

    @model_validator(mode="after")
    def validate_source(self):

        if self.entry_source == "RESERVATION":

            if self.reservation_id is None:
                raise ValueError(
                    "Reservation ID is required."
                )

        elif self.reservation_id is not None:

            raise ValueError(
                "Reservation ID is only valid "
                "for reservation sessions."
            )

        return self


# ==========================================
# 3. ENTRY CONFIRMATION
# ==========================================

class EntryConfirmation(BaseModel):

    event_id: str = Field(
        min_length=1,
        max_length=100
    )

    occurred_at: datetime | None = None

    @field_validator("occurred_at")
    @classmethod
    def require_timezone(cls, value):

        if value is not None and (
            value.tzinfo is None
            or value.utcoffset() is None
        ):
            raise ValueError(
                "Timezone information is required."
            )

        return value


# ==========================================
# 4. EXIT CONFIRMATION
# ==========================================

class ExitConfirmation(BaseModel):

    event_id: str = Field(
        min_length=1,
        max_length=100
    )

    occurred_at: datetime | None = None

    @field_validator("occurred_at")
    @classmethod
    def require_timezone(cls, value):

        if value is not None and (
            value.tzinfo is None
            or value.utcoffset() is None
        ):
            raise ValueError(
                "Timezone information is required."
            )

        return value


# ==========================================
# 5. PAYMENT SETTLEMENT
# ==========================================

class PaymentSettlement(BaseModel):

    amount_due: Decimal = Field(
        ge=0,
        decimal_places=2
    )

    amount_paid: Decimal = Field(
        ge=0,
        decimal_places=2
    )

    payment_status: PaymentStatus

    payment_reference: str | None = Field(
        default=None,
        max_length=100
    )

    @model_validator(mode="after")
    def validate_payment(self):

        if (
            self.payment_status == "PAID"
            and self.amount_paid < self.amount_due
        ):
            raise ValueError(
                "Payment is not fully settled."
            )

        if self.payment_status == "WAIVED":
            return self

        if (
            self.amount_paid == 0
            and self.payment_status == "PARTIAL"
        ):
            raise ValueError(
                "Partial payment requires a paid amount."
            )

        return self


# ==========================================
# 6. SESSION RESPONSE
# ==========================================

class SessionResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True
    )

    id: int

    reference: str

    reservation_id: int | None

    vehicle_plate: str | None

    place_code: str

    entry_source: EntrySource

    status: SessionStatus

    entry_at: datetime | None

    entry_event_id: str | None

    exit_requested_at: datetime | None

    exit_at: datetime | None

    exit_event_id: str | None

    duration_minutes: int | None

    amount_due: Decimal | None

    amount_paid: Decimal

    balance_due: Decimal | None

    payment_status: PaymentStatus

    payment_reference: str | None

    notes: str | None

    created_at: datetime

    updated_at: datetime
