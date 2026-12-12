CREATE TABLE IF NOT EXISTS parking_sessions (

    id SERIAL PRIMARY KEY,

    reference VARCHAR(40) NOT NULL UNIQUE,

    reservation_id INTEGER
        REFERENCES reservations(id)
        ON DELETE SET NULL,

    vehicle_plate VARCHAR(30),

    place_code VARCHAR(10) NOT NULL,

    entry_source VARCHAR(20) NOT NULL,

    status VARCHAR(25) NOT NULL DEFAULT 'PENDING_ENTRY',

    entry_at TIMESTAMPTZ,

    entry_event_id VARCHAR(100) UNIQUE,

    exit_requested_at TIMESTAMPTZ,

    exit_at TIMESTAMPTZ,

    exit_event_id VARCHAR(100) UNIQUE,

    amount_due NUMERIC(10,2),

    amount_paid NUMERIC(10,2) NOT NULL DEFAULT 0,

    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',

    payment_reference VARCHAR(100),

    notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT ck_session_place
        CHECK (place_code IN ('P1', 'P2', 'P3', 'P4')),

    CONSTRAINT ck_session_status
        CHECK (
            status IN (
                'PENDING_ENTRY',
                'ACTIVE',
                'PAYMENT_PENDING',
                'CLOSED',
                'DISPUTED'
            )
        ),

    CONSTRAINT ck_session_source
        CHECK (
            entry_source IN (
                'RESERVATION',
                'ANONYMOUS',
                'MANUAL'
            )
        ),

    CONSTRAINT ck_session_payment_status
        CHECK (
            payment_status IN (
                'UNPAID',
                'PARTIAL',
                'PAID',
                'WAIVED'
            )
        ),

    CONSTRAINT ck_session_amount_paid
        CHECK (amount_paid >= 0)
);


CREATE INDEX IF NOT EXISTS ix_sessions_vehicle_plate
ON parking_sessions(vehicle_plate);


CREATE INDEX IF NOT EXISTS ix_sessions_status
ON parking_sessions(status);


CREATE INDEX IF NOT EXISTS ix_sessions_place
ON parking_sessions(place_code);


CREATE INDEX IF NOT EXISTS ix_sessions_reservation
ON parking_sessions(reservation_id);


CREATE UNIQUE INDEX IF NOT EXISTS uq_active_session_per_place
ON parking_sessions(place_code)
WHERE status IN (
    'PENDING_ENTRY',
    'ACTIVE',
    'PAYMENT_PENDING'
);