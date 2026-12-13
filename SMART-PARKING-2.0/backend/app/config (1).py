
from decimal import Decimal
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):

    APP_NAME: str = "SMART PARKING 2.0"
    APP_VERSION: str = "1.0.0"
    DEBUG: bool = False
    COOKIE_SECURE: bool = False
    MQTT_TLS: bool = False
    MQTT_CA_FILE: str | None = None
    MQTT_ALLOW_COMMANDS: bool = False
    MQTT_ENABLED: bool = True
    WEB_ORIGIN: str = "http://127.0.0.1:5173"

    HOURLY_RATE_DH: Decimal = Field(default=Decimal("5.00"), gt=0, max_digits=7, decimal_places=2)

    DB_HOST: str
    DB_PORT: int = 5432
    DB_NAME: str
    DB_USER: str
    DB_PASSWORD: str

    MQTT_BROKER: str = "localhost"
    MQTT_PORT: int = 1883
    MQTT_USERNAME: str = ""
    MQTT_PASSWORD: str = ""
    MQTT_TOPIC: str = "smartparking2/demo/#"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )


settings = Settings()
