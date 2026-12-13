from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import test_database_connection

# =====================================
# MQTT SERVICE
# =====================================

from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
    is_mqtt_connected,
)

# =====================================
# API ROUTERS
# =====================================

from app.routers.alerts import router as alerts_router
from app.services.alert_service import start_monitor, stop_monitor
from app.routers.payments import router as payments_router
from app.routers.parking import router as parking_router
from app.routers.sensors import router as sensors_router
from app.routers.history import router as history_router
from app.routers.statistics import router as statistics_router
from app.routers.barriers import router as barriers_router
from app.routers.reservations import router as reservations_router
from app.routers.sessions import router as sessions_router
from app.routers.vehicles import router as vehicles_router


# =====================================
# INITIALISATION FASTAPI
# =====================================

app = FastAPI(

    title=settings.APP_NAME,

    version=settings.APP_VERSION,

    description="SMART PARKING 2.0 Backend API"
)

# =====================================
# CORS CONFIGURATION
# =====================================

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# =====================================
# ENREGISTREMENT DES ROUTERS
# =====================================

app.include_router(alerts_router)
app.include_router(payments_router)
app.include_router(parking_router)

app.include_router(sensors_router)

app.include_router(history_router)

app.include_router(statistics_router)

app.include_router(barriers_router)
app.include_router(reservations_router)
app.include_router(sessions_router)
app.include_router(vehicles_router)


# =====================================
# MQTT STARTUP / SHUTDOWN
# =====================================

@app.on_event("startup")
def startup_event():

    start_mqtt_service()
    start_monitor()


@app.on_event("shutdown")
def shutdown_event():

    stop_monitor()
    stop_mqtt_service()


# =====================================
# ROUTE PRINCIPALE
# =====================================

@app.get("/")
def root():

    return {

        "message": "SMART PARKING 2.0 Backend is running",

        "version": settings.APP_VERSION,

        "mqtt_connected": is_mqtt_connected()
    }


# =====================================
# HEALTH CHECK
# =====================================

@app.get("/health")
def health_check():

    try:

        result = test_database_connection()

        return {

            "status": (
                "healthy"
                if is_mqtt_connected()
                else "degraded"
            ),

            "database": "connected",

            "mqtt": (
                "connected"
                if is_mqtt_connected()
                else "disconnected"
            ),

            "database_name": result[0],

            "database_user": result[1]
        }

    except Exception as error:

        raise HTTPException(

            status_code=503,

            detail=f"Database connection failed: {str(error)}"
        )
