ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS unlocked_gen_slots INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'rack_count'
    ) THEN
        ALTER TABLE public.profiles ADD COLUMN rack_count INTEGER NOT NULL DEFAULT 1;

        UPDATE public.user_miners
        SET slot_index = slot_index + 100000
        WHERE slot_index IS NOT NULL;

        WITH ranked AS (
            SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY slot_index) - 1 AS rn
            FROM public.user_miners
            WHERE slot_index IS NOT NULL
        )
        UPDATE public.user_miners um
        SET slot_index = CASE WHEN r.rn < 24 THEN r.rn ELSE NULL END
        FROM ranked r
        WHERE um.id = r.id;

        UPDATE public.profiles p
        SET rack_count = LEAST(4, GREATEST(1, CEIL(GREATEST(
                LEAST(COALESCE(p.office_slots, 6), 24),
                (SELECT COUNT(*) FROM public.user_miners um WHERE um.user_id = p.id AND um.slot_index IS NOT NULL)
            )::NUMERIC / 6)::INTEGER));

        UPDATE public.profiles SET office_slots = rack_count * 6;
    END IF;
END $$;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rack_layout JSONB NOT NULL DEFAULT '[]'::jsonb;

UPDATE public.profiles SET rack_count = LEAST(4, GREATEST(1, rack_count))
WHERE rack_count NOT BETWEEN 1 AND 4;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_rack_count_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_rack_count_range CHECK (rack_count BETWEEN 1 AND 4);

ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

UPDATE public.miners
SET is_active = id IN (1, 5, 9, 10, 14, 18, 19, 23, 27, 28, 32, 36, 37, 41, 45, 46, 50, 54,
                       55, 59, 63, 64, 68, 72, 73, 77, 81, 82, 86, 90, 91, 95, 99, 100)
WHERE id <= 100
  AND NOT EXISTS (SELECT 1 FROM public.miners m WHERE m.id <= 100 AND NOT m.is_active);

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

GRANT SELECT ON public.decor_items TO authenticated, anon;
GRANT ALL ON public.decor_items TO service_role;

ALTER TABLE public.decor_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view decor catalog" ON public.decor_items;
CREATE POLICY "Anyone can view decor catalog"
    ON public.decor_items FOR SELECT
    TO authenticated, anon
    USING (true);

INSERT INTO public.decor_items (key, name, kind, price_ovk, bonus_percent, description, sort_order) VALUES
('poster_hodl',    'Постер «HODL»',         'poster', 5,     0.5, 'Классика для стены майнера',            10),
('poster_moon',    'Постер «To the Moon»',  'poster', 60,    1.0, 'Ракета летит к луне',                   11),
('poster_matrix',  'Постер «Matrix»',       'poster', 900,   2.0, 'Зелёный код бежит по стене',            12),
('rug_basic',      'Серый коврик',          'rug',    8,     0.5, 'Чтобы стул не царапал пол',             20),
('rug_coin',       'Ковёр «OVK-монета»',    'rug',    120,   1.0, 'Круглый ковёр с золотой монетой',       21),
('rug_circuit',    'Ковёр «Плата»',         'rug',    1500,  2.0, 'Узор печатной платы',                   22),
('neon_ovk',       'Неон «OVK»',            'neon',   40,    1.0, 'Зелёная неоновая вывеска',              30),
('neon_bolt',      'Неон «Молния»',         'neon',   400,   1.5, 'Жёлтая молния над стойкой',             31),
('neon_rainbow',   'Неон «Rainbow»',        'neon',   6000,  2.0, 'Переливается всеми цветами',            32),
('wall_brick',     'Кирпичные стены',       'wall',   30,    0.5, 'Лофт-стиль для гаражного майнинга',     40),
('wall_server',    'Стены серверной',       'wall',   700,   1.5, 'Тёмные панели дата-центра',             41),
('wall_synth',     'Стены «Synthwave»',     'wall',   9000,  2.0, 'Закат 80-х в пикселях',                 42),
('floor_tiles',    'Плитка',                'floor',  25,    0.5, 'Чёрно-белая шахматка',                  50),
('floor_metal',    'Металлический пол',     'floor',  650,   1.5, 'Рифлёный пол технозоны',                51),
('floor_grid',     'Неоновая сетка',        'floor',  8000,  2.0, 'Светящаяся сетка киберпространства',    52)
ON CONFLICT (key) DO UPDATE SET
    name = EXCLUDED.name,
    kind = EXCLUDED.kind,
    price_ovk = EXCLUDED.price_ovk,
    bonus_percent = EXCLUDED.bonus_percent,
    description = EXCLUDED.description,
    sort_order = EXCLUDED.sort_order;

CREATE TABLE IF NOT EXISTS public.user_decor (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    decor_key TEXT NOT NULL REFERENCES public.decor_items(key),
    equipped BOOLEAN NOT NULL DEFAULT FALSE,
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, decor_key)
);

ALTER TABLE public.user_decor ADD COLUMN IF NOT EXISTS equipped BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.user_decor ADD COLUMN IF NOT EXISTS purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

GRANT SELECT ON public.user_decor TO authenticated;
GRANT ALL ON public.user_decor TO service_role;

ALTER TABLE public.user_decor ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own decor" ON public.user_decor;
CREATE POLICY "Users can view own decor"
    ON public.user_decor FOR SELECT
    USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.buy_decor(p_key TEXT)
RETURNS DECIMAL AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_item RECORD;
    v_balance DECIMAL;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT * INTO v_item FROM decor_items WHERE key = p_key;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Предмет не найден';
    END IF;

    PERFORM 1 FROM profiles WHERE id = v_uid FOR UPDATE;
    PERFORM sync_player_state(v_uid);

    SELECT balance_ovk INTO v_balance
    FROM profiles WHERE id = v_uid AND NOT is_banned
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден или заблокирован';
    END IF;

    IF EXISTS (SELECT 1 FROM user_decor WHERE user_id = v_uid AND decor_key = p_key) THEN
        RAISE EXCEPTION 'Предмет уже куплен';
    END IF;

    IF v_balance < v_item.price_ovk THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_item.price_ovk, 2);
    END IF;

    UPDATE profiles
    SET balance_ovk = balance_ovk - v_item.price_ovk,
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk INTO v_balance;

    UPDATE user_decor ud SET equipped = FALSE
    FROM decor_items di
    WHERE ud.decor_key = di.key AND ud.user_id = v_uid AND di.kind = v_item.kind;

    INSERT INTO user_decor (user_id, decor_key, equipped)
    VALUES (v_uid, p_key, TRUE);

    RETURN v_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_decor_equipped(p_key TEXT, p_equipped BOOLEAN)
RETURNS VOID AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_kind TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT di.kind INTO v_kind
    FROM user_decor ud JOIN decor_items di ON di.key = ud.decor_key
    WHERE ud.user_id = v_uid AND ud.decor_key = p_key;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Предмет не куплен';
    END IF;

    PERFORM sync_player_state(v_uid);

    IF p_equipped THEN
        UPDATE user_decor ud SET equipped = FALSE
        FROM decor_items di
        WHERE ud.decor_key = di.key AND ud.user_id = v_uid AND di.kind = v_kind;
    END IF;

    UPDATE user_decor SET equipped = p_equipped
    WHERE user_id = v_uid AND decor_key = p_key;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.calculate_offline_earnings(p_user_id UUID)
RETURNS DECIMAL AS $$
DECLARE
    v_last_sync TIMESTAMPTZ;
    v_gen_slots INTEGER;
    v_minutes NUMERIC;
    v_power_avail NUMERIC;
    v_power_used NUMERIC := 0;
    v_base NUMERIC := 0;
    v_decor NUMERIC := 0;
    rec RECORD;
BEGIN
    SELECT last_sync_at, COALESCE(unlocked_gen_slots, 1)
    INTO v_last_sync, v_gen_slots
    FROM profiles WHERE id = p_user_id;

    IF v_last_sync IS NULL THEN
        RETURN 0;
    END IF;

    v_minutes := GREATEST(0, LEAST(EXTRACT(EPOCH FROM (NOW() - v_last_sync)) / 60, 1440));
    IF v_minutes <= 0 OR to_regprocedure('public.office_buffer(uuid)') IS NOT NULL THEN
        RETURN 0;
    END IF;

    IF to_regprocedure('public.player_rate(uuid)') IS NOT NULL THEN
        RETURN public.player_rate(p_user_id) * v_minutes * 0.5;
    END IF;

    BEGIN
        SELECT COALESCE(SUM(g.power_output_watts), 0) INTO v_power_avail
        FROM user_generators ug
        JOIN generators g ON g.id = ug.generator_id
        WHERE ug.user_id = p_user_id
          AND ug.slot_index BETWEEN 1 AND v_gen_slots;
    EXCEPTION WHEN undefined_table OR undefined_column THEN
        v_power_avail := NULL;
    END;

    FOR rec IN
        SELECT m.ovk_per_minute, m.power_watts
        FROM user_miners um
        JOIN miners m ON m.id = um.miner_id
        WHERE um.user_id = p_user_id AND um.slot_index IS NOT NULL
        ORDER BY um.slot_index
    LOOP
        IF v_power_avail IS NULL OR v_power_used + rec.power_watts <= v_power_avail THEN
            v_power_used := v_power_used + rec.power_watts;
            v_base := v_base + rec.ovk_per_minute;
        END IF;
    END LOOP;

    IF v_base <= 0 THEN
        RETURN 0;
    END IF;

    SELECT LEAST(COALESCE(SUM(di.bonus_percent), 0), 10) INTO v_decor
    FROM user_decor ud JOIN decor_items di ON di.key = ud.decor_key
    WHERE ud.user_id = p_user_id AND ud.equipped;

    RETURN v_base * v_minutes * (1 + v_decor / 100) * 0.5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.buy_decor(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_decor_equipped(TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_offline_earnings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_player_state(UUID) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.buy_decor(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_decor_equipped(TEXT, BOOLEAN) FROM anon;

NOTIFY pgrst, 'reload schema';
