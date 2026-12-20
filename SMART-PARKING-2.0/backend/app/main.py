from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from app.config import settings
from app.database import test_database_connection
from app.services.mqtt_service import start_mqtt_service, stop_mqtt_service, is_mqtt_connected
from app.services.alert_service import start_monitor, stop_monitor
from app import security, mobile_api, simulation
from app.routers import (alerts, payments, parking, sensors, history, statistics, barriers,
                         reservations, sessions, vehicles, settings as site)


@asynccontextmanager
async def lifespan(app):
    simulation.install()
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
mobile_origins = ["http://localhost:8081","http://127.0.0.1:8081"]
app.add_middleware(CORSMiddleware,allow_origins=origins+mobile_origins,allow_credentials=True,
                   allow_methods=["GET","POST","PATCH","PUT","DELETE"],
                   allow_headers=["Content-Type","X-Parking-Client","Authorization"])


@app.middleware("http")
async def protect(request:Request,call_next):
    origin=request.headers.get("origin")
    if origin in mobile_origins and origin not in origins and not request.url.path.startswith("/mobile/"):
        return JSONResponse({"detail":"Use the mobile API."},status_code=403)
    if request.method not in ("GET","HEAD","OPTIONS"):
        if request.url.path.startswith("/mobile/"):
            # Native clients have no Origin. Mobile sessions use bearer tokens only.
            if origin and origin not in mobile_origins:
                return JSONResponse({"detail":"Mobile origin rejected."},status_code=403)
        elif (origin and origin not in origins) or request.headers.get("X-Parking-Client")!="web":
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


app.include_router(simulation.router)
app.include_router(mobile_api.router)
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

@app.get('/checkout-return',include_in_schema=False)
def checkout_return():
    from fastapi.responses import PlainTextResponse
    return PlainTextResponse("Smart Parking • Environnement de test. Revenez au ticket et appuyez sur Vérifier. Aucun débit réel.")

from app.forecasting import router as ai_router
app.include_router(ai_router)
