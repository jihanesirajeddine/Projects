from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import settings
from app.database import test_database_connection
from app.services.mqtt_service import start_mqtt_service, stop_mqtt_service, is_mqtt_connected
from app.services.alert_service import start_monitor, stop_monitor
from app import security
from app.routers import (alerts, payments, parking, sensors, history, statistics, barriers,
                         reservations, sessions, vehicles, settings as site)


@asynccontextmanager
async def lifespan(app):
    if settings.MQTT_ENABLED:
        start_mqtt_service()
    start_monitor()
    try:
        yield
    finally:
        stop_monitor()
        if settings.MQTT_ENABLED:
            stop_mqtt_service()


app = FastAPI(title=settings.APP_NAME, version=settings.APP_VERSION, lifespan=lifespan)
origins = [settings.WEB_ORIGIN.rstrip("/"), "http://localhost:5173","http://127.0.0.1:5173"]
app.add_middleware(CORSMiddleware,allow_origins=origins,allow_credentials=True,
                   allow_methods=["GET","POST","PATCH","PUT","DELETE"],
                   allow_headers=["Content-Type","X-Parking-Client"])


@app.middleware("http")
async def protect(request:Request,call_next):
    if request.method not in ("GET","HEAD","OPTIONS"):
        origin=request.headers.get("origin")
        if (origin and origin not in origins) or request.headers.get("X-Parking-Client")!="web":
            return JSONResponse({"detail":"Client header or origin rejected."},status_code=403)
    response=await call_next(request)
    response.headers["Cache-Control"]="no-store"
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["X-Frame-Options"]="DENY"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request,exc):
    # Never echo submitted credentials or raw request bodies.
    return JSONResponse({"detail":[{"loc":list(e["loc"]),"msg":e["msg"]} for e in exc.errors()]},
                        status_code=422)


app.include_router(security.router)
app.include_router(site.router)
for module in (parking,sensors,history,statistics,barriers,alerts):
    app.include_router(module.router,dependencies=[Depends(security.require_user)])
for module in (payments,reservations,sessions,vehicles):
    app.include_router(module.router,dependencies=[Depends(security.staff)])


@app.get("/")
def root():
    return {"message":"SMART PARKING 2.0 API","version":settings.APP_VERSION}


@app.get("/health")
def health_check():
    try:
        test_database_connection()
    except Exception as error:
        raise HTTPException(503,"Database unavailable.") from error
    online=is_mqtt_connected()
    return {"status":"healthy" if online else "degraded","database":"connected",
            "mqtt":"connected" if online else "disconnected"}
