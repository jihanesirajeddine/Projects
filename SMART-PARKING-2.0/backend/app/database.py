
from sqlalchemy import create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, DeclarativeBase

from app.config import settings


# =====================================
# 1. DATABASE URL
# =====================================

DATABASE_URL = URL.create(
    drivername="postgresql+psycopg",
    username=settings.DB_USER,
    password=settings.DB_PASSWORD,
    host=settings.DB_HOST,
    port=settings.DB_PORT,
    database=settings.DB_NAME
)


# =====================================
# 2. DATABASE ENGINE
# =====================================

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    echo=False, hide_parameters=True
)


# =====================================
# 3. SESSION FACTORY
# =====================================

SessionLocal = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False
)


# =====================================
# 4. SQLALCHEMY BASE
# =====================================

class Base(DeclarativeBase):
    pass


# =====================================
# 5. DATABASE DEPENDENCY
# =====================================

def get_db():

    db = SessionLocal()

    try:
        yield db

    finally:
        db.close()


# =====================================
# 6. CONNECTION TEST
# =====================================

def test_database_connection():

    with engine.connect() as connection:

        result = connection.execute(
            text("""
                SELECT
                    current_database(),
                    current_user,
                    version()
            """)
        )

        return result.fetchone()
