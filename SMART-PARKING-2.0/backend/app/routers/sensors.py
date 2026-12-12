from fastapi import APIRouter, Depends, Query, Path, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.sensor_reading import SensorReading
from app.schemas.sensor import SensorReadingResponse


EXPECTED_SENSOR_COUNT = 6

router = APIRouter(
    prefix="/api/v1/sensors",
    tags=["Sensors"]
)


@router.get(
    "/latest",
    response_model=list[SensorReadingResponse]
)
def get_latest_sensor_readings(
    limit: int = Query(
        default=EXPECTED_SENSOR_COUNT,
        ge=1,
        le=EXPECTED_SENSOR_COUNT
    ),
    db: Session = Depends(get_db)
):
    """Return the latest reading of each configured sensor."""

    ranked_readings = (
        db.query(
            SensorReading.id.label("reading_id"),
            func.row_number().over(
                partition_by=SensorReading.sensor_number,
                order_by=(
                    SensorReading.measured_at.desc(),
                    SensorReading.id.desc()
                )
            ).label("row_number")
        )
        .filter(
            SensorReading.sensor_number.between(
                1,
                EXPECTED_SENSOR_COUNT
            )
        )
        .subquery()
    )

    query = (
        db.query(SensorReading)
        .join(
            ranked_readings,
            SensorReading.id == ranked_readings.c.reading_id
        )
        .filter(ranked_readings.c.row_number == 1)
        .order_by(SensorReading.sensor_number.asc())
    )

    return query.limit(limit).all()


@router.get(
    "/history",
    response_model=list[SensorReadingResponse]
)
def get_sensor_history(
    sensor_number: int | None = Query(
        default=None,
        ge=1,
        le=EXPECTED_SENSOR_COUNT
    ),
    limit: int = Query(
        default=60,
        ge=1,
        le=500
    ),
    db: Session = Depends(get_db)
):
    """Return recent measurements, optionally filtered by sensor number."""

    query = db.query(SensorReading)

    if sensor_number is not None:
        query = query.filter(
            SensorReading.sensor_number == sensor_number
        )
    else:
        query = query.filter(
            SensorReading.sensor_number.between(
                1,
                EXPECTED_SENSOR_COUNT
            )
        )

    return (
        query
        .order_by(
            SensorReading.measured_at.desc(),
            SensorReading.id.desc()
        )
        .limit(limit)
        .all()
    )


@router.get(
    "/{sensor_number}/latest",
    response_model=SensorReadingResponse
)
def get_sensor_latest(
    sensor_number: int = Path(
        ...,
        ge=1,
        le=EXPECTED_SENSOR_COUNT
    ),
    db: Session = Depends(get_db)
):
    """Return the latest reading of a specific sensor."""

    reading = (
        db.query(SensorReading)
        .filter(SensorReading.sensor_number == sensor_number)
        .order_by(
            SensorReading.measured_at.desc(),
            SensorReading.id.desc()
        )
        .first()
    )

    if reading is None:
        raise HTTPException(
            status_code=404,
            detail=f"No reading found for sensor {sensor_number}"
        )

    return reading
