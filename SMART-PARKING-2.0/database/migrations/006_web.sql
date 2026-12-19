CREATE TABLE IF NOT EXISTS web_users (
 id SERIAL PRIMARY KEY, username VARCHAR(48) UNIQUE NOT NULL,
 password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','operator','viewer')),
 active BOOLEAN NOT NULL DEFAULT TRUE, compact BOOLEAN NOT NULL DEFAULT FALSE,
 badge BOOLEAN NOT NULL DEFAULT TRUE, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS web_sessions (
 token_id UUID PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES web_users(id),
 expires TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS web_session_user ON web_sessions(user_id);
CREATE TABLE IF NOT EXISTS alert_reads (
 user_id INTEGER REFERENCES web_users(id), alert_id BIGINT REFERENCES parking_alerts(id),
 read_at TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY (user_id,alert_id)
);
CREATE TABLE IF NOT EXISTS site_settings (
 id INTEGER PRIMARY KEY CHECK(id=1), name VARCHAR(60) NOT NULL DEFAULT 'SMART PARKING',
 address VARCHAR(180) NOT NULL DEFAULT '', hourly_rate NUMERIC(7,2) NOT NULL CHECK(hourly_rate>0),
 sensor_seconds INTEGER NOT NULL DEFAULT 15 CHECK(sensor_seconds BETWEEN 5 AND 300),
 payment_minutes INTEGER NOT NULL DEFAULT 0 CHECK(payment_minutes BETWEEN 0 AND 1440),
 max_booking_hours INTEGER NOT NULL DEFAULT 24 CHECK(max_booking_hours BETWEEN 0 AND 8760),
 grace_minutes INTEGER NOT NULL DEFAULT 0 CHECK(grace_minutes BETWEEN 0 AND 60),
 version INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE parking_sessions ADD COLUMN IF NOT EXISTS entry_rate NUMERIC(7,2);
ALTER TABLE parking_sessions ADD COLUMN IF NOT EXISTS entry_grace INTEGER;
CREATE INDEX IF NOT EXISTS parking_snapshot_time ON parking_snapshots(recorded_at);
CREATE INDEX IF NOT EXISTS parking_event_time ON parking_events(occurred_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS reading_recent ON sensor_readings(sensor_number,measured_at DESC);
