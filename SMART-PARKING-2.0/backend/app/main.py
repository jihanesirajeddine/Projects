
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException

from app.config import settings
from app.database import test_database_connection

from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
    is_mqtt_connected,
)

from app.routers.parking import router as parking_router
from app.routers.sensors import router as sensors_router
from app.routers.history import router as history_router
from app.routers.statistics import router as statistics_router


# =====================================
# 1. LIFESPAN
# =====================================

@asynccontextmanager
async def lifespan(app: FastAPI):

    start_mqtt_service()

    yield

    stop_mqtt_service()


# =====================================
# 2. INITIALISATION FASTAPI
# =====================================

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="SMART PARKING 2.0 Backend API",
    lifespan=lifespan,
)


# =====================================
# 3. ENREGISTREMENT DES ROUTERS
# =====================================

app.include_router(parking_router)
app.include_router(sensors_router)
app.include_router(history_router)
app.include_router(statistics_router)


# =====================================
# 4. ROUTE PRINCIPALE
# =====================================

@app.get("/")
def root():

    return {
        "message": "SMART PARKING 2.0 Backend is running",
        "version": settings.APP_VERSION,
    }


# =====================================
# 5. HEALTH CHECK COMPLET
# =====================================

@app.get("/health")
def health_check():

    try:

        result = test_database_connection()

        database_status = "connected"

        mqtt_status = (
            "connected"
            if is_mqtt_connected()
            else "disconnected"
        )

        response = {
            "application": settings.APP_NAME,
            "status": (
                "healthy"
                if mqtt_status == "connected"
                else "degraded"
            ),
            "database": database_status,
            "database_name": result[0],
            "database_user": result[1],
            "mqtt": mqtt_status,
            "mqtt_broker": settings.MQTT_BROKER,
            "mqtt_port": settings.MQTT_PORT,
        }

        if mqtt_status == "disconnected":

            raise HTTPException(
                status_code=503,
                detail=response,
            )

        return response

    except HTTPException:
        raise

    except Exception as error:

        raise HTTPException(
            status_code=503,
            detail={
                "status": "unhealthy",
                "database": "disconnected",
                "error": str(error),
            },
        )
