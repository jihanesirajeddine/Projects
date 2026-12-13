CREATE TABLE IF NOT EXISTS parking_alerts (
    id BIGSERIAL PRIMARY KEY,
    incident_key VARCHAR(100) NOT NULL,
    kind VARCHAR(30) NOT NULL,
    severity VARCHAR(12) NOT NULL CHECK (severity IN ('critical','warning')),
    source VARCHAR(80) NOT NULL,
    title VARCHAR(120) NOT NULL,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    read_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_open_parking_alert
    ON parking_alerts(incident_key) WHERE resolved_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_parking_alerts_unread
    ON parking_alerts(id) WHERE read_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_sensor_recent_valid
    ON sensor_readings(sensor_number, measured_at DESC) WHERE distance_cm > 0;
