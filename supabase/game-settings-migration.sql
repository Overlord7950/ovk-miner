CREATE TABLE IF NOT EXISTS public.game_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT ALL ON public.game_settings TO service_role;
GRANT SELECT ON public.game_settings TO authenticated;
GRANT SELECT ON public.game_settings TO anon;

ALTER TABLE public.game_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view game settings" ON public.game_settings;
CREATE POLICY "Anyone can view game settings"
    ON public.game_settings FOR SELECT
    TO authenticated, anon
    USING (true);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'game_settings' AND column_name = 'key'
    ) THEN
        EXECUTE $q$
            INSERT INTO public.game_settings (key, value)
            VALUES ('music_config', '{"preset":"chiptune1","customUrl":""}')
            ON CONFLICT (key) DO NOTHING
        $q$;
    END IF;
END $$;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS free_name_change_used BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS player_level INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS current_room INTEGER NOT NULL DEFAULT 1;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS room_2_unlocked BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE public.profiles
ADD COLUMN IF NOT EXISTS room_3_unlocked BOOLEAN NOT NULL DEFAULT FALSE;
