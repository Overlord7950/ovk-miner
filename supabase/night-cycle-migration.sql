-- ==========================================================================
-- OVK Miner — миграция "ночного цикла":
--   1. Аркада: игровые сессии + временные бусты мощности (24 ч)
--   2. Слияние майнеров (3 одинаковых → майнер на 10 позиций выше)
--   3. Декор комнаты (постеры, ковры, неон, стены, пол) с пассивным бонусом
--   4. Энергоменеджмент: майнеры сверх лимита генераторов отключаются
--   5. Офлайн-доход с учётом энергии, бустов и декора
--
-- Запускать в Supabase SQL Editor ПОСЛЕ schema.sql и game-settings-migration.sql.
-- Скрипт идемпотентен: его можно выполнять повторно.
-- Все изменения данных идут через SECURITY DEFINER функции с проверкой
-- auth.uid() — клиент не может напрямую писать в новые таблицы.
-- ==========================================================================

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS unlocked_gen_slots INTEGER NOT NULL DEFAULT 1;

-- --------------------------------------------------------------------------
-- 1. АРКАДА И БУСТЫ
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.arcade_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    game_key TEXT NOT NULL,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    score INTEGER,
    boost_percent NUMERIC(6, 3) NOT NULL DEFAULT 0,
    boost_expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_arcade_sessions_user ON public.arcade_sessions(user_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_arcade_sessions_boost ON public.arcade_sessions(user_id, boost_expires_at);

GRANT SELECT ON public.arcade_sessions TO authenticated;
GRANT ALL ON public.arcade_sessions TO service_role;

ALTER TABLE public.arcade_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own arcade sessions" ON public.arcade_sessions;
CREATE POLICY "Users can view own arcade sessions"
    ON public.arcade_sessions FOR SELECT
    USING (auth.uid() = user_id);

-- Параметры мини-игр. ДОЛЖНЫ совпадать с src/lib/game/arcade.ts
--   max_score    — абсолютный потолок очков за забег
--   max_rate     — максимум очков в секунду (защита от подделки счёта)
--   min_seconds  — минимальная длительность забега
--   target_score — очки для максимального буста за забег
CREATE OR REPLACE FUNCTION public.arcade_config(
    p_game TEXT,
    OUT max_score INTEGER,
    OUT max_rate NUMERIC,
    OUT min_seconds NUMERIC,
    OUT target_score INTEGER
) AS $$
BEGIN
    IF p_game = 'stacker' THEN
        max_score := 60; max_rate := 1.5; min_seconds := 3; target_score := 25;
    ELSIF p_game = 'catcher' THEN
        max_score := 150; max_rate := 4; min_seconds := 40; target_score := 80;
    ELSE
        max_score := NULL;
    END IF;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Старт забега: сервер фиксирует время начала, чтобы проверить длительность
CREATE OR REPLACE FUNCTION public.arcade_start(p_game_key TEXT)
RETURNS UUID AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_cfg RECORD;
    v_id UUID;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND is_banned) THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;

    SELECT * INTO v_cfg FROM arcade_config(p_game_key);
    IF v_cfg.max_score IS NULL THEN
        RAISE EXCEPTION 'Неизвестная игра';
    END IF;

    -- Простейший rate limit: не чаще одного старта в 3 секунды
    IF EXISTS (
        SELECT 1 FROM arcade_sessions
        WHERE user_id = v_uid AND started_at > NOW() - INTERVAL '3 seconds'
    ) THEN
        RAISE EXCEPTION 'Слишком часто. Подождите пару секунд';
    END IF;

    INSERT INTO arcade_sessions (user_id, game_key)
    VALUES (v_uid, p_game_key)
    RETURNING id INTO v_id;

    RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Финиш забега: сервер обрезает счёт по правилам и выдаёт буст на 24 часа.
-- Суммарный активный буст ограничен 50%.
CREATE OR REPLACE FUNCTION public.arcade_finish(p_session_id UUID, p_score INTEGER)
RETURNS TABLE (
    accepted_score INTEGER,
    boost_percent NUMERIC,
    boost_expires_at TIMESTAMPTZ,
    total_boost NUMERIC
) AS $$
#variable_conflict use_column
DECLARE
    v_uid UUID := auth.uid();
    v_session RECORD;
    v_cfg RECORD;
    v_elapsed NUMERIC;
    v_score INTEGER;
    v_active NUMERIC;
    v_pct NUMERIC;
    v_expires TIMESTAMPTZ;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT * INTO v_session
    FROM arcade_sessions s
    WHERE s.id = p_session_id AND s.user_id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Игровая сессия не найдена';
    END IF;

    IF v_session.finished_at IS NOT NULL THEN
        RAISE EXCEPTION 'Награда за эту игру уже получена';
    END IF;

    SELECT * INTO v_cfg FROM arcade_config(v_session.game_key);
    v_elapsed := EXTRACT(EPOCH FROM (NOW() - v_session.started_at));

    IF v_elapsed > 1800 THEN
        v_score := 0; -- сессия протухла (больше 30 минут)
    ELSIF v_elapsed < v_cfg.min_seconds THEN
        v_score := 0; -- слишком быстро для честной игры
    ELSE
        v_score := GREATEST(0, LEAST(
            COALESCE(p_score, 0),
            v_cfg.max_score,
            FLOOR(v_elapsed * v_cfg.max_rate)::INTEGER
        ));
    END IF;

    SELECT COALESCE(SUM(s.boost_percent), 0) INTO v_active
    FROM arcade_sessions s
    WHERE s.user_id = v_uid AND s.boost_expires_at > NOW();

    -- До 5% мощности за забег, пропорционально очкам
    v_pct := ROUND(LEAST(v_score::NUMERIC / v_cfg.target_score, 1) * 5, 2);
    v_pct := LEAST(v_pct, GREATEST(0, 50 - v_active));
    v_expires := CASE WHEN v_pct > 0 THEN NOW() + INTERVAL '24 hours' ELSE NULL END;

    -- Перед изменением бустов фиксируем доход по старой ставке
    PERFORM sync_player_state(v_uid);

    UPDATE arcade_sessions s
    SET finished_at = NOW(),
        score = v_score,
        boost_percent = v_pct,
        boost_expires_at = v_expires
    WHERE s.id = p_session_id;

    RETURN QUERY SELECT v_score, v_pct, v_expires, v_active + v_pct;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- --------------------------------------------------------------------------
-- 2. СЛИЯНИЕ МАЙНЕРОВ
-- 3 одинаковых майнера из инвентаря → 1 майнер с id + 10 (следующий тир).
-- Константы ДОЛЖНЫ совпадать с src/lib/game/merge.ts
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.merge_miners(p_miner_id INTEGER)
RETURNS UUID AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_ids UUID[];
    v_new_id UUID;
    v_target INTEGER := p_miner_id + 10;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    IF EXISTS (SELECT 1 FROM profiles WHERE id = v_uid AND is_banned) THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM miners WHERE id = v_target) THEN
        RAISE EXCEPTION 'Этот майнер уже максимального уровня';
    END IF;

    SELECT array_agg(t.id) INTO v_ids
    FROM (
        SELECT um.id FROM user_miners um
        WHERE um.user_id = v_uid
          AND um.miner_id = p_miner_id
          AND um.slot_index IS NULL
        ORDER BY um.purchased_at
        LIMIT 3
        FOR UPDATE
    ) t;

    IF COALESCE(array_length(v_ids, 1), 0) < 3 THEN
        RAISE EXCEPTION 'Нужно 3 одинаковых майнера в инвентаре';
    END IF;

    DELETE FROM user_miners WHERE id = ANY(v_ids);

    INSERT INTO user_miners (user_id, miner_id, slot_index)
    VALUES (v_uid, v_target, NULL)
    RETURNING id INTO v_new_id;

    RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- --------------------------------------------------------------------------
-- 3. ДЕКОР КОМНАТЫ
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS public.decor_items (
    key TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('poster', 'rug', 'neon', 'wall', 'floor')),
    price_ovk DECIMAL(20, 6) NOT NULL,
    bonus_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    description TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
);

GRANT SELECT ON public.decor_items TO authenticated, anon;
GRANT ALL ON public.decor_items TO service_role;

ALTER TABLE public.decor_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view decor catalog" ON public.decor_items;
CREATE POLICY "Anyone can view decor catalog"
    ON public.decor_items FOR SELECT
    TO authenticated, anon
    USING (true);

-- Один предмет каждого типа может быть надет → суммарный бонус не выше 10%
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

GRANT SELECT ON public.user_decor TO authenticated;
GRANT ALL ON public.user_decor TO service_role;

ALTER TABLE public.user_decor ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own decor" ON public.user_decor;
CREATE POLICY "Users can view own decor"
    ON public.user_decor FOR SELECT
    USING (auth.uid() = user_id);

-- Покупка декора: проверка баланса на сервере, предмет сразу надевается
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

    IF EXISTS (SELECT 1 FROM user_decor WHERE user_id = v_uid AND decor_key = p_key) THEN
        RAISE EXCEPTION 'Предмет уже куплен';
    END IF;

    SELECT balance_ovk INTO v_balance
    FROM profiles WHERE id = v_uid AND NOT is_banned
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден или заблокирован';
    END IF;

    IF v_balance < v_item.price_ovk THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_item.price_ovk, 2);
    END IF;

    -- Фиксируем накопленный доход до смены бонуса декора
    PERFORM sync_player_state(v_uid);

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

-- Надеть / снять купленный предмет (один предмет на тип)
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

-- --------------------------------------------------------------------------
-- 4–5. ОФЛАЙН-ДОХОД С ЭНЕРГИЕЙ, БУСТАМИ И ДЕКОРОМ
-- Логика ДОЛЖНА совпадать с src/lib/game/economy.ts (getOfficeStats):
--   • майнеры получают питание по порядку слотов, пока хватает мощности
--     генераторов; не поместившиеся — отключены (0 дохода)
--   • бонус декора: сумма надетых предметов, максимум 10%
--   • бусты аркады: учитываются только минуты, когда буст был активен,
--     суммарно не более +50%
--   • офлайн-эффективность 50%, максимум 24 часа
-- --------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.calculate_offline_earnings(p_user_id UUID)
RETURNS DECIMAL AS $$
DECLARE
    v_last_sync TIMESTAMPTZ;
    v_gen_slots INTEGER;
    v_minutes NUMERIC;
    v_window_start TIMESTAMPTZ;
    v_power_avail NUMERIC;
    v_power_used NUMERIC := 0;
    v_base NUMERIC := 0;
    v_decor NUMERIC := 0;
    v_boost_pct_minutes NUMERIC := 0;
    v_effective_minutes NUMERIC;
    rec RECORD;
BEGIN
    SELECT last_sync_at, COALESCE(unlocked_gen_slots, 1)
    INTO v_last_sync, v_gen_slots
    FROM profiles WHERE id = p_user_id;

    IF v_last_sync IS NULL THEN
        RETURN 0;
    END IF;

    v_minutes := GREATEST(0, LEAST(EXTRACT(EPOCH FROM (NOW() - v_last_sync)) / 60, 1440));
    IF v_minutes <= 0 THEN
        RETURN 0;
    END IF;
    v_window_start := NOW() - ((v_minutes * 60)::DOUBLE PRECISION * INTERVAL '1 second');

    -- Доступная мощность генераторов (если таблиц генераторов нет — без лимита)
    BEGIN
        SELECT COALESCE(SUM(g.power_output_watts), 0) INTO v_power_avail
        FROM user_generators ug
        JOIN generators g ON g.id = ug.generator_id
        WHERE ug.user_id = p_user_id
          AND ug.slot_index BETWEEN 1 AND v_gen_slots;
    EXCEPTION WHEN undefined_table OR undefined_column THEN
        v_power_avail := NULL;
    END;

    -- Питание майнеров по порядку слотов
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

    SELECT COALESCE(SUM(
        s.boost_percent * GREATEST(0,
            EXTRACT(EPOCH FROM (LEAST(s.boost_expires_at, NOW()) - GREATEST(s.finished_at, v_window_start))) / 60
        )
    ), 0) INTO v_boost_pct_minutes
    FROM arcade_sessions s
    WHERE s.user_id = p_user_id
      AND s.boost_percent > 0
      AND s.boost_expires_at > v_window_start;

    v_effective_minutes := v_minutes * (1 + v_decor / 100)
        + LEAST(v_boost_pct_minutes / 100, v_minutes * 0.5);

    RETURN v_base * v_effective_minutes * 0.5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

GRANT EXECUTE ON FUNCTION public.arcade_start(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.arcade_finish(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_miners(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_decor(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_decor_equipped(TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_offline_earnings(UUID) TO authenticated;

REVOKE EXECUTE ON FUNCTION public.arcade_start(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.arcade_finish(UUID, INTEGER) FROM anon;
REVOKE EXECUTE ON FUNCTION public.merge_miners(INTEGER) FROM anon;
REVOKE EXECUTE ON FUNCTION public.buy_decor(TEXT) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_decor_equipped(TEXT, BOOLEAN) FROM anon;
