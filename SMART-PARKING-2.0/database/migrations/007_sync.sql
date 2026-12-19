-- Application transactionnelle après création des tables mobiles par SQLAlchemy.
UPDATE site_settings SET max_booking_hours=24, version=version+1
WHERE id=1 AND (max_booking_hours=0 OR max_booking_hours>24);
CREATE INDEX IF NOT EXISTS ix_sensor_latest_sp ON sensor_readings(sensor_number,measured_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS ix_active_sp ON reservations(place_code,start_at,end_at) WHERE status IN ('CONFIRMED','PENDING');
CREATE INDEX IF NOT EXISTS ix_sp_ticket_owner ON mobile_tickets(uid,ref);
