CREATE TABLE IF NOT EXISTS reservations (

    id SERIAL PRIMARY KEY,

    reference VARCHAR(30) NOT NULL UNIQUE,

    customer_name VARCHAR(120) NOT NULL,

    customer_phone VARCHAR(30) NOT NULL,

    vehicle_plate VARCHAR(30) NOT NULL,

    place_code VARCHAR(10) NOT NULL,

    start_at TIMESTAMPTZ NOT NULL,

    end_at TIMESTAMPTZ NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',

    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_reservation_place
        CHECK (place_code IN ('P1', 'P2', 'P3', 'P4')),

    CONSTRAINT ck_reservation_time
        CHECK (start_at < end_at),

    CONSTRAINT ck_reservation_status
        CHECK (
            status IN (
                'PENDING',
                'CONFIRMED',
                'CANCELLED',
                'COMPLETED',
                'EXPIRED'
            )
        )
);

CREATE INDEX IF NOT EXISTS ix_reservations_vehicle_plate
ON reservations(vehicle_plate);

CREATE INDEX IF NOT EXISTS ix_reservations_place_dates
ON reservations(place_code, start_at, end_at);

CREATE INDEX IF NOT EXISTS ix_reservations_status
ON reservations(status);