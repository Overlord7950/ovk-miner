ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS rarity TEXT;
ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS description TEXT;

CREATE TABLE IF NOT EXISTS public.generators (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    tier INTEGER NOT NULL CHECK (tier BETWEEN 1 AND 10),
    price_ovk DECIMAL(20, 6) NOT NULL CHECK (price_ovk >= 0),
    power_output_watts INTEGER NOT NULL CHECK (power_output_watts > 0),
    is_starter BOOLEAN NOT NULL DEFAULT false,
    icon_key TEXT NOT NULL DEFAULT 'custom',
    description TEXT,
    image_url TEXT
);

ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS is_starter BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS icon_key TEXT NOT NULL DEFAULT 'custom';
ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS description TEXT;

DO $$
BEGIN
    IF to_regclass('public.user_generators') IS NULL THEN
        CREATE TABLE public.user_generators (
            id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
            generator_id INTEGER NOT NULL REFERENCES public.generators(id),
            slot_index INTEGER NOT NULL CHECK (slot_index >= 1),
            purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            UNIQUE (user_id, slot_index)
        );

        ALTER TABLE public.user_generators ENABLE ROW LEVEL SECURITY;

        CREATE POLICY "Users manage own generators"
            ON public.user_generators FOR ALL
            TO authenticated
            USING (auth.uid() = user_id)
            WITH CHECK (auth.uid() = user_id);

        GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_generators TO authenticated;
    END IF;
END $$;

ALTER TABLE public.generators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view generator catalog" ON public.generators;
CREATE POLICY "Anyone can view generator catalog"
    ON public.generators FOR SELECT
    TO authenticated, anon
    USING (true);

GRANT SELECT ON public.generators TO authenticated, anon;

CREATE TABLE IF NOT EXISTS public.decor_items (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('poster', 'rug', 'neon', 'wall', 'floor')),
    price_ovk DECIMAL(20, 6) NOT NULL,
    bonus_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    description TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.decor_items ADD COLUMN IF NOT EXISTS bonus_percent NUMERIC(5, 2) NOT NULL DEFAULT 0;
ALTER TABLE public.decor_items ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.decor_items ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.decor_items ADD COLUMN IF NOT EXISTS image_url TEXT;

ALTER TABLE public.decor_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view decor catalog" ON public.decor_items;
CREATE POLICY "Anyone can view decor catalog"
    ON public.decor_items FOR SELECT
    TO authenticated, anon
    USING (true);

GRANT SELECT ON public.decor_items TO authenticated, anon;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rack_layout JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE TABLE IF NOT EXISTS public.rack_items (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity BETWEEN 2 AND 12),
    price_ovk DECIMAL(20, 6) NOT NULL CHECK (price_ovk >= 0),
    image_url TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.rack_items ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.rack_items ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.rack_items ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.rack_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view rack catalog" ON public.rack_items;
CREATE POLICY "Anyone can view rack catalog"
    ON public.rack_items FOR SELECT
    TO authenticated, anon
    USING (true);

GRANT SELECT ON public.rack_items TO authenticated, anon;

GRANT ALL ON public.miners TO service_role;
GRANT ALL ON public.generators TO service_role;
GRANT ALL ON public.user_generators TO service_role;
GRANT ALL ON public.decor_items TO service_role;
GRANT ALL ON public.rack_items TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.rack_items_id_seq TO service_role;

NOTIFY pgrst, 'reload schema';
