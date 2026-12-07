ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS rarity TEXT;
ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS image_url TEXT;
ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.decor_items ADD COLUMN IF NOT EXISTS image_url TEXT;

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

GRANT SELECT ON public.rack_items TO authenticated, anon;
GRANT ALL ON public.rack_items TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.rack_items_id_seq TO service_role;

ALTER TABLE public.rack_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view rack catalog" ON public.rack_items;
CREATE POLICY "Anyone can view rack catalog"
    ON public.rack_items FOR SELECT
    TO authenticated, anon
    USING (true);

GRANT ALL ON public.miners TO service_role;
GRANT ALL ON public.generators TO service_role;
GRANT ALL ON public.decor_items TO service_role;
