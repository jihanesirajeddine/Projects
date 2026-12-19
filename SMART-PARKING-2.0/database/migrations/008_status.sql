-- À lancer dans la transaction de setup_mobile.py après 007.
-- L'état sans mesure ne doit jamais déclencher une attribution de place libre.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.parking_places'::regclass
               AND conname='parking_places_status_check' AND contype='c'
               AND position('unknown' in pg_get_constraintdef(oid))=0) THEN
        ALTER TABLE public.parking_places DROP CONSTRAINT parking_places_status_check;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='public.parking_places'::regclass
                   AND conname='parking_places_status_check') THEN
        ALTER TABLE public.parking_places ADD CONSTRAINT parking_places_status_check
          CHECK(status IN ('free','occupied','unknown'));
    END IF;
END $$;
ALTER TABLE public.parking_places ALTER COLUMN status SET DEFAULT 'unknown';
ALTER TABLE public.parking_snapshots ALTER COLUMN total_places SET DEFAULT 4;
