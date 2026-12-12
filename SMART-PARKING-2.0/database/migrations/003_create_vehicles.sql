-- ==========================================
-- 1. CREATE VEHICLES TABLE
-- ==========================================

CREATE TABLE IF NOT EXISTS vehicles (

    id SERIAL PRIMARY KEY,

    user_id INTEGER,

    plate_number VARCHAR(30) NOT NULL,

    brand VARCHAR(80),

    model VARCHAR(80),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_vehicles_plate
        UNIQUE (plate_number)

);


-- ==========================================
-- 2. CREATE INDEXES
-- ==========================================

CREATE INDEX IF NOT EXISTS ix_vehicles_user_id
ON vehicles(user_id);


CREATE INDEX IF NOT EXISTS ix_vehicles_brand_model
ON vehicles(brand, model);


-- ==========================================
-- 3. LINK PARKING SESSIONS TO VEHICLES
-- ==========================================

ALTER TABLE parking_sessions

ADD COLUMN IF NOT EXISTS vehicle_id INTEGER
REFERENCES vehicles(id)
ON DELETE SET NULL;


CREATE INDEX IF NOT EXISTS ix_sessions_vehicle_id
ON parking_sessions(vehicle_id);


-- ==========================================
-- 4. BACKFILL EXISTING VEHICLES
-- ==========================================

INSERT INTO vehicles (plate_number)

SELECT DISTINCT UPPER(TRIM(vehicle_plate))

FROM parking_sessions

WHERE vehicle_plate IS NOT NULL

AND TRIM(vehicle_plate) <> ''

ON CONFLICT (plate_number) DO NOTHING;


-- ==========================================
-- 5. LINK HISTORICAL SESSIONS
-- ==========================================

UPDATE parking_sessions AS ps

SET vehicle_id = v.id

FROM vehicles AS v

WHERE UPPER(TRIM(ps.vehicle_plate)) = v.plate_number

AND ps.vehicle_id IS NULL;