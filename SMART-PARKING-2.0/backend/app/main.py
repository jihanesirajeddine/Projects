
from fastapi import FastAPI, HTTPException

from app.config import settings
from app.database import test_database_connection


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="SMART PARKING 2.0 Backend API"
)


@app.get("/")
def root():

    return {
        "message": "SMART PARKING 2.0 Backend is running",
        "version": settings.APP_VERSION
    }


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
