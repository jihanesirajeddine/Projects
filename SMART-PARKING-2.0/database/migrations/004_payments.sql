-- Run in a single transaction via backend/migrate_payments.py.
CREATE TABLE IF NOT EXISTS parking_payments (
    receipt_id UUID PRIMARY KEY,
    session_id INTEGER NOT NULL REFERENCES parking_sessions(id) ON DELETE RESTRICT,
    method VARCHAR(15) NOT NULL CHECK (method IN ('CASH','CARD','TRANSFER')),
    external_ref VARCHAR(100),
    amount NUMERIC(10,2) NOT NULL CHECK (amount > 0),
    total_due NUMERIC(10,2) NOT NULL,
    paid_after NUMERIC(10,2) NOT NULL CHECK (paid_after >= amount AND paid_after <= total_due),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (method, external_ref)
);
CREATE INDEX IF NOT EXISTS ix_payments_session ON parking_payments(session_id);
-- A confirmed exit releases the space even if an outstanding balance remains.
CREATE UNIQUE INDEX IF NOT EXISTS uq_unexited_session_per_place
ON parking_sessions(place_code)
WHERE exit_at IS NULL AND status IN ('PENDING_ENTRY','ACTIVE','PAYMENT_PENDING');
DROP INDEX IF EXISTS uq_active_session_per_place;
