from fastapi import FastAPI, HTTPException

from app.config import settings
from app.database import test_database_connection

# Import du service MQTT
from app.services.mqtt_service import (
    start_mqtt_service,
    stop_mqtt_service,
)


# =====================================
# INITIALISATION FASTAPI
# =====================================

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="SMART PARKING 2.0 Backend API"
)


# =====================================
# MQTT STARTUP / SHUTDOWN
# =====================================

@app.on_event("startup")
def startup_event():
    start_mqtt_service()


@app.on_event("shutdown")
def shutdown_event():
    stop_mqtt_service()


# =====================================
# ROUTE PRINCIPALE
# =====================================

@app.get("/")
def root():

    return {
        "message": "SMART PARKING 2.0 Backend is running",
        "version": settings.APP_VERSION
    }


# =====================================
# HEALTH CHECK
# =====================================

@app.get("/health")
def health_check():

    try:

        result = test_database_connection()

        return {
            "status": "healthy",
            "database": "connected",
            "database_name": result[0],
            "database_user": result[1]
        }

    except Exception as error:

        raise HTTPException(
            status_code=503,
            detail=f"Database connection failed: {str(error)}"
        )