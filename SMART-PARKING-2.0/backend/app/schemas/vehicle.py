from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
)


class VehicleCreate(BaseModel):

    user_id: int | None = Field(
        default=None,
        gt=0
    )

    plate_number: str = Field(
        min_length=2,
        max_length=30
    )

    brand: str | None = Field(
        default=None,
        max_length=80
    )

    model: str | None = Field(
        default=None,
        max_length=80
    )

    @field_validator("plate_number")
    @classmethod
    def normalize_plate(cls, value):

        return " ".join(
            value.strip().upper().split()
        )

    @field_validator("brand", "model")
    @classmethod
    def normalize_text(cls, value):

        if value is None:
            return None

        return value.strip() or None


class VehicleUpdate(BaseModel):

    user_id: int | None = Field(
        default=None,
        gt=0
    )

    plate_number: str | None = Field(
        default=None,
        min_length=2,
        max_length=30
    )

    brand: str | None = Field(
        default=None,
        max_length=80
    )

    model: str | None = Field(
        default=None,
        max_length=80
    )

    @field_validator("plate_number")
    @classmethod
    def normalize_plate(cls, value):

        if value is None:
            return None

        return " ".join(
            value.strip().upper().split()
        )

    @field_validator("brand", "model")
    @classmethod
    def normalize_text(cls, value):

        if value is None:
            return None

        return value.strip() or None


class VehicleResponse(BaseModel):

    model_config = ConfigDict(
        from_attributes=True
    )

    id: int

    user_id: int | None

    plate_number: str

    brand: str | None

    model: str | None

    created_at: object

    updated_at: object