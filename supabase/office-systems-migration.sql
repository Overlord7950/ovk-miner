ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pool_mode TEXT NOT NULL DEFAULT 'ovk';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS pool_mode_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS parts BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS prestige_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cooling_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS serviced_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

UPDATE public.profiles SET pool_mode = 'ovk' WHERE pool_mode NOT IN ('ovk', 'exp', 'parts');
UPDATE public.profiles SET parts = 0 WHERE parts < 0;
UPDATE public.profiles SET prestige_level = LEAST(10, GREATEST(0, prestige_level)) WHERE prestige_level NOT BETWEEN 0 AND 10;
UPDATE public.profiles SET cooling_level = LEAST(5, GREATEST(0, cooling_level)) WHERE cooling_level NOT BETWEEN 0 AND 5;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_pool_mode_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_pool_mode_check CHECK (pool_mode IN ('ovk', 'exp', 'parts'));
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_parts_nonneg;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_parts_nonneg CHECK (parts >= 0);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_prestige_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_prestige_range CHECK (prestige_level BETWEEN 0 AND 10);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_cooling_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_cooling_range CHECK (cooling_level BETWEEN 0 AND 5);

CREATE TABLE IF NOT EXISTS public.security_events (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID,
    kind TEXT NOT NULL,
    detail JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS security_events_user_idx ON public.security_events (user_id, created_at DESC);
ALTER TABLE public.security_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.security_events FROM anon, authenticated;
GRANT ALL ON public.security_events TO service_role;

CREATE OR REPLACE FUNCTION public.log_security_event(p_user UUID, p_kind TEXT, p_detail JSONB)
RETURNS VOID AS $$
BEGIN
    INSERT INTO security_events (user_id, kind, detail)
    VALUES (p_user, LEFT(COALESCE(p_kind, 'unknown'), 64), COALESCE(p_detail, '{}'::jsonb));
EXCEPTION WHEN others THEN
    NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.audit_profile_tamper()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF NEW.balance_ovk > OLD.balance_ovk
           OR NEW.exp IS DISTINCT FROM OLD.exp
           OR NEW.player_level IS DISTINCT FROM OLD.player_level
           OR NEW.office_slots IS DISTINCT FROM OLD.office_slots
           OR NEW.unlocked_gen_slots IS DISTINCT FROM OLD.unlocked_gen_slots
           OR NEW.parts IS DISTINCT FROM OLD.parts
           OR NEW.prestige_level IS DISTINCT FROM OLD.prestige_level
           OR NEW.cooling_level IS DISTINCT FROM OLD.cooling_level
           OR NEW.pool_mode IS DISTINCT FROM OLD.pool_mode
           OR NEW.buffer_ovk IS DISTINCT FROM OLD.buffer_ovk THEN
            PERFORM public.log_security_event(OLD.id, 'profile_tamper', jsonb_build_object(
                'balance', jsonb_build_array(OLD.balance_ovk, NEW.balance_ovk),
                'exp', jsonb_build_array(OLD.exp, NEW.exp),
                'level', jsonb_build_array(OLD.player_level, NEW.player_level),
                'parts', jsonb_build_array(OLD.parts, NEW.parts),
                'prestige', jsonb_build_array(OLD.prestige_level, NEW.prestige_level)
            ));
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS audit_profile_tamper ON public.profiles;
CREATE TRIGGER audit_profile_tamper
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.audit_profile_tamper();

CREATE OR REPLACE FUNCTION public.protect_profile_systems()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF TG_OP = 'INSERT' THEN
            NEW.pool_mode := 'ovk';
            NEW.pool_mode_at := NULL;
            NEW.parts := 0;
            NEW.prestige_level := 0;
            NEW.cooling_level := 0;
            NEW.serviced_at := NOW();
        ELSE
            NEW.pool_mode := OLD.pool_mode;
            NEW.pool_mode_at := OLD.pool_mode_at;
            NEW.parts := OLD.parts;
            NEW.prestige_level := OLD.prestige_level;
            NEW.cooling_level := OLD.cooling_level;
            NEW.serviced_at := OLD.serviced_at;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS protect_profile_systems ON public.profiles;
CREATE TRIGGER protect_profile_systems
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_systems();

CREATE OR REPLACE FUNCTION public.miner_rarity_key(p_id INTEGER, p_rarity TEXT)
RETURNS TEXT AS $$
    SELECT COALESCE(
        NULLIF(p_rarity, ''),
        CASE WHEN p_id >= 100 THEN 'galactic'
        ELSE (ARRAY['common','uncommon','rare','super_rare','epic','legendary','mythic','cosmic','divine','immortal','supreme','galactic'])[LEAST(12, GREATEST(1, (GREATEST(1, p_id) - 1) / 9 + 1))]
        END
    );
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.rack_ranges(p_user UUID)
RETURNS TABLE (rack_index INTEGER, slot_start INTEGER, slot_cap INTEGER) AS $$
DECLARE
    v_count INTEGER;
    v_layout JSONB;
    v_start INTEGER := 0;
    v_cap INTEGER;
    v_raw NUMERIC;
    i INTEGER;
BEGIN
    SELECT LEAST(4, GREATEST(1, COALESCE(p.rack_count, 1))), COALESCE(p.rack_layout, '[]'::jsonb)
    INTO v_count, v_layout
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    FOR i IN 0..(v_count - 1) LOOP
        v_cap := 6;
        IF i > 0 AND jsonb_typeof(v_layout) = 'array' THEN
            BEGIN
                v_raw := (v_layout -> i ->> 'cap')::NUMERIC;
            EXCEPTION WHEN others THEN
                v_raw := NULL;
            END;
            IF v_raw IS NOT NULL AND v_raw > 0 THEN
                v_cap := LEAST(12, GREATEST(2, FLOOR(v_raw)::INTEGER));
            END IF;
        END IF;
        rack_index := i;
        slot_start := v_start;
        slot_cap := v_cap;
        RETURN NEXT;
        v_start := v_start + v_cap;
    END LOOP;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.rack_bonus_percent(p_user UUID)
RETURNS NUMERIC AS $$
DECLARE
    v_total NUMERIC := 0;
    v_count INTEGER;
    v_kinds INTEGER;
    r RECORD;
BEGIN
    FOR r IN SELECT * FROM public.rack_ranges(p_user) LOOP
        SELECT COUNT(*), COUNT(DISTINCT public.miner_rarity_key(m.id, m.rarity))
        INTO v_count, v_kinds
        FROM user_miners um
        JOIN miners m ON m.id = um.miner_id
        WHERE um.user_id = p_user
          AND um.slot_index >= r.slot_start
          AND um.slot_index < r.slot_start + r.slot_cap;
        IF v_count >= r.slot_cap THEN
            v_total := v_total + 3;
            IF v_kinds = 1 THEN
                v_total := v_total + 2;
            END IF;
        END IF;
    END LOOP;
    RETURN LEAST(20, v_total);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.office_heat(p_user UUID)
RETURNS TABLE (temp NUMERIC, heat_mult NUMERIC) AS $$
DECLARE
    v_gen_slots INTEGER;
    v_capacity INTEGER;
    v_cooling INTEGER;
    v_serviced TIMESTAMPTZ;
    v_avail NUMERIC := 0;
    v_used NUMERIC := 0;
    v_placed INTEGER := 0;
    v_load NUMERIC;
    v_dust NUMERIC;
    v_temp NUMERIC;
BEGIN
    SELECT LEAST(4, GREATEST(1, COALESCE(p.unlocked_gen_slots, 1))),
           LEAST(48, GREATEST(0, COALESCE(p.office_slots, 6))),
           LEAST(5, GREATEST(0, COALESCE(p.cooling_level, 0))),
           LEAST(COALESCE(p.serviced_at, NOW()), NOW())
    INTO v_gen_slots, v_capacity, v_cooling, v_serviced
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT COALESCE(SUM(ROUND(g.power_output_watts * public.generator_upgrade_mult(ug.upgrade_level))), 0)
    INTO v_avail
    FROM user_generators ug
    JOIN generators g ON g.id = ug.generator_id
    WHERE ug.user_id = p_user AND ug.slot_index BETWEEN 1 AND v_gen_slots;

    SELECT COALESCE(SUM(m.power_watts), 0), COUNT(*)
    INTO v_used, v_placed
    FROM user_miners um
    JOIN miners m ON m.id = um.miner_id
    WHERE um.user_id = p_user AND um.slot_index IS NOT NULL AND um.slot_index < v_capacity;

    v_load := CASE
        WHEN v_used <= 0 THEN 0
        WHEN v_avail <= 0 THEN 1.5
        ELSE LEAST(1.5, v_used / v_avail)
    END;
    v_dust := LEAST(20, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - v_serviced)) / 3600) * 0.5);
    v_temp := GREATEST(18, 28 + 35 * v_load + 12 * (v_placed::NUMERIC / GREATEST(1, v_capacity)) + v_dust - 6 * v_cooling);

    temp := ROUND(v_temp, 1);
    heat_mult := CASE WHEN v_temp >= 95 THEN 0.7 WHEN v_temp >= 80 THEN 0.85 ELSE 1 END;
    RETURN NEXT;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.pool_rate_factor(p_mode TEXT)
RETURNS NUMERIC AS $$
    SELECT CASE p_mode WHEN 'exp' THEN 0.75 WHEN 'parts' THEN 0.8 ELSE 1 END::NUMERIC;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.pool_exp_factor(p_mode TEXT)
RETURNS NUMERIC AS $$
    SELECT CASE p_mode WHEN 'exp' THEN 2 ELSE 1 END::NUMERIC;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.miner_release_parts(p_tier INTEGER, p_level INTEGER, p_fill NUMERIC)
RETURNS INTEGER AS $$
    SELECT GREATEST(0, FLOOR(GREATEST(1, COALESCE(p_tier, 1)) * (1 + 0.5 * LEAST(3, GREATEST(0, COALESCE(p_level, 0)))) * LEAST(1, GREATEST(0, COALESCE(p_fill, 0)))))::INTEGER;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.miner_disassemble_parts(p_tier INTEGER, p_level INTEGER)
RETURNS INTEGER AS $$
    SELECT (2 * GREATEST(1, COALESCE(p_tier, 1)) + 3 * LEAST(3, GREATEST(0, COALESCE(p_level, 0))))::INTEGER;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.office_systems(p_user UUID)
RETURNS TABLE (
    temp NUMERIC,
    heat_mult NUMERIC,
    rack_bonus NUMERIC,
    pool_mode TEXT,
    pool_factor NUMERIC,
    prestige_level INTEGER,
    prestige_mult NUMERIC,
    system_mult NUMERIC
) AS $$
#variable_conflict use_column
DECLARE
    v_mode TEXT;
    v_prestige INTEGER;
    v_temp NUMERIC;
    v_heat NUMERIC;
    v_rack NUMERIC;
BEGIN
    SELECT COALESCE(p.pool_mode, 'ovk'), LEAST(10, GREATEST(0, COALESCE(p.prestige_level, 0)))
    INTO v_mode, v_prestige
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    SELECT h.temp, h.heat_mult INTO v_temp, v_heat FROM public.office_heat(p_user) h;
    v_rack := COALESCE(public.rack_bonus_percent(p_user), 0);

    temp := COALESCE(v_temp, 28);
    heat_mult := COALESCE(v_heat, 1);
    rack_bonus := v_rack;
    pool_mode := v_mode;
    pool_factor := public.pool_rate_factor(v_mode);
    prestige_level := v_prestige;
    prestige_mult := 1 + 0.1 * v_prestige;
    system_mult := public.pool_rate_factor(v_mode) * COALESCE(v_heat, 1) * (1 + 0.1 * v_prestige) * (1 + v_rack / 100);
    RETURN NEXT;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.player_rate(p_user UUID)
RETURNS NUMERIC AS $$
DECLARE
    v_gen_slots INTEGER;
    v_capacity INTEGER;
    v_power_avail NUMERIC := 0;
    v_power_used NUMERIC := 0;
    v_base NUMERIC := 0;
    v_decor NUMERIC := 0;
    v_system NUMERIC := 1;
    rec RECORD;
BEGIN
    SELECT LEAST(4, GREATEST(1, COALESCE(unlocked_gen_slots, 1))), LEAST(48, GREATEST(0, COALESCE(office_slots, 6)))
    INTO v_gen_slots, v_capacity
    FROM profiles WHERE id = p_user;
    IF NOT FOUND THEN
        RETURN 0;
    END IF;

    SELECT COALESCE(SUM(ROUND(g.power_output_watts * public.generator_upgrade_mult(ug.upgrade_level))), 0)
    INTO v_power_avail
    FROM user_generators ug
    JOIN generators g ON g.id = ug.generator_id
    WHERE ug.user_id = p_user
      AND ug.slot_index BETWEEN 1 AND v_gen_slots;

    FOR rec IN
        SELECT m.ovk_per_minute * public.miner_upgrade_mult(um.upgrade_level) AS income, m.power_watts
        FROM user_miners um
        JOIN miners m ON m.id = um.miner_id
        WHERE um.user_id = p_user
          AND um.slot_index IS NOT NULL
          AND um.slot_index < v_capacity
        ORDER BY um.slot_index
    LOOP
        IF v_power_used + rec.power_watts <= v_power_avail THEN
            v_power_used := v_power_used + rec.power_watts;
            v_base := v_base + rec.income;
        ELSE
            v_base := v_base + rec.income * 0.5;
        END IF;
    END LOOP;

    IF v_base <= 0 THEN
        RETURN 0;
    END IF;

    BEGIN
        SELECT LEAST(COALESCE(SUM(di.bonus_percent), 0), 10) INTO v_decor
        FROM user_decor ud JOIN decor_items di ON di.key = ud.decor_key
        WHERE ud.user_id = p_user AND ud.equipped;
    EXCEPTION WHEN undefined_table THEN
        v_decor := 0;
    END;

    SELECT COALESCE(s.system_mult, 1) INTO v_system FROM public.office_systems(p_user) s;

    RETURN v_base * (1 + v_decor / 100) * COALESCE(v_system, 1);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.miner_buffer_state(p_user UUID)
RETURNS TABLE (
    user_miner_id UUID,
    miner_id INTEGER,
    tier INTEGER,
    upgrade_level INTEGER,
    slot_index INTEGER,
    powered BOOLEAN,
    rate NUMERIC,
    cap NUMERIC,
    amount NUMERIC,
    exp_full INTEGER,
    last_release_at TIMESTAMPTZ
) AS $$
#variable_conflict use_column
DECLARE
    v_gen_slots INTEGER;
    v_capacity INTEGER;
    v_boost TIMESTAMPTZ;
    v_power_avail NUMERIC := 0;
    v_power_used NUMERIC := 0;
    v_decor NUMERIC := 0;
    v_system NUMERIC := 1;
    v_mult NUMERIC;
    v_rate NUMERIC;
    v_powered BOOLEAN;
    v_buf NUMERIC;
    v_at TIMESTAMPTZ;
    v_minutes NUMERIC;
    v_overlap NUMERIC;
    v_cap NUMERIC;
    rec RECORD;
BEGIN
    SELECT LEAST(4, GREATEST(1, COALESCE(p.unlocked_gen_slots, 1))),
           LEAST(48, GREATEST(0, COALESCE(p.office_slots, 6))),
           p.boost_until
    INTO v_gen_slots, v_capacity, v_boost
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT COALESCE(SUM(ROUND(g.power_output_watts * public.generator_upgrade_mult(ug.upgrade_level))), 0)
    INTO v_power_avail
    FROM user_generators ug
    JOIN generators g ON g.id = ug.generator_id
    WHERE ug.user_id = p_user
      AND ug.slot_index BETWEEN 1 AND v_gen_slots;

    BEGIN
        SELECT LEAST(COALESCE(SUM(di.bonus_percent), 0), 10) INTO v_decor
        FROM user_decor ud JOIN decor_items di ON di.key = ud.decor_key
        WHERE ud.user_id = p_user AND ud.equipped;
    EXCEPTION WHEN undefined_table THEN
        v_decor := 0;
    END;
    SELECT COALESCE(s.system_mult, 1) INTO v_system FROM public.office_systems(p_user) s;
    v_mult := (1 + COALESCE(v_decor, 0) / 100) * COALESCE(v_system, 1);

    FOR rec IN
        SELECT um.id AS um_id,
               um.miner_id AS m_id,
               m.tier AS m_tier,
               LEAST(3, GREATEST(0, COALESCE(um.upgrade_level, 0))) AS lvl,
               um.slot_index AS slot,
               m.ovk_per_minute * public.miner_upgrade_mult(um.upgrade_level) AS income,
               m.power_watts AS watts,
               mb.buffer_ovk AS buf,
               mb.buffer_at AS buf_at,
               mb.last_release_at AS released_at
        FROM user_miners um
        JOIN miners m ON m.id = um.miner_id
        LEFT JOIN miner_buffers mb ON mb.user_miner_id = um.id
        WHERE um.user_id = p_user
        ORDER BY um.slot_index NULLS LAST, um.id
    LOOP
        v_rate := 0;
        v_powered := false;
        IF rec.slot IS NOT NULL AND rec.slot < v_capacity THEN
            IF v_power_used + rec.watts <= v_power_avail THEN
                v_power_used := v_power_used + rec.watts;
                v_powered := true;
                v_rate := rec.income * v_mult;
            ELSE
                v_rate := rec.income * 0.5 * v_mult;
            END IF;
        END IF;

        v_buf := GREATEST(0, COALESCE(rec.buf, 0));
        v_at := LEAST(COALESCE(rec.buf_at, NOW()), NOW());
        v_minutes := GREATEST(0, EXTRACT(EPOCH FROM (NOW() - v_at)) / 60);
        v_overlap := 0;
        IF v_boost IS NOT NULL THEN
            v_overlap := GREATEST(0, EXTRACT(EPOCH FROM (LEAST(v_boost, NOW()) - GREATEST(v_boost - INTERVAL '2 minutes', v_at))) / 60);
        END IF;
        v_cap := public.miner_buffer_cap(rec.income);

        user_miner_id := rec.um_id;
        miner_id := rec.m_id;
        tier := rec.m_tier;
        upgrade_level := rec.lvl;
        slot_index := rec.slot;
        powered := v_powered;
        rate := v_rate;
        cap := v_cap;
        amount := GREATEST(v_buf, LEAST(v_cap, v_buf + v_rate * (v_minutes + 0.5 * v_overlap)));
        exp_full := public.miner_release_exp(rec.m_tier, rec.lvl);
        last_release_at := rec.released_at;
        RETURN NEXT;
    END LOOP;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

DROP FUNCTION IF EXISTS public.claim_buffer();
CREATE FUNCTION public.claim_buffer()
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC, exp_gained INTEGER, new_exp BIGINT, new_level INTEGER, parts_gained INTEGER, released_count INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_pool NUMERIC;
    v_miners NUMERIC := 0;
    v_amount NUMERIC;
    v_gain INTEGER := 0;
    v_parts INTEGER := 0;
    v_count INTEGER := 0;
    v_mode TEXT;
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT GREATEST(0, COALESCE(p.buffer_ovk, 0)), p.exp, p.player_level, COALESCE(p.pool_mode, 'ovk')
    INTO v_pool, v_exp, v_level, v_mode
    FROM profiles p WHERE p.id = v_uid;

    SELECT COALESCE(SUM(FLOOR(s.amount * 100000000) / 100000000), 0),
           COALESCE(SUM(CASE WHEN s.cap > 0 THEN FLOOR(s.exp_full * public.pool_exp_factor(v_mode) * LEAST(1, s.amount / s.cap)) ELSE 0 END), 0),
           COALESCE(SUM(CASE WHEN v_mode = 'parts' AND s.cap > 0 THEN public.miner_release_parts(s.tier, s.upgrade_level, s.amount / s.cap) ELSE 0 END), 0),
           COUNT(*) FILTER (WHERE FLOOR(s.amount * 100000000) > 0)
    INTO v_miners, v_gain, v_parts, v_count
    FROM public.miner_buffer_state(v_uid) s;

    v_amount := FLOOR((v_pool + v_miners) * 100000000) / 100000000;
    IF v_amount <= 0 THEN
        RAISE EXCEPTION 'Буфер пуст — нечего собирать';
    END IF;

    UPDATE miner_buffers
    SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NOW()
    WHERE user_id = v_uid;

    INSERT INTO miner_buffers (user_miner_id, user_id, buffer_ovk, buffer_at, last_release_at)
    SELECT um.id, v_uid, 0, NOW(), NOW() FROM user_miners um WHERE um.user_id = v_uid
    ON CONFLICT (user_miner_id) DO NOTHING;

    UPDATE profiles
    SET balance_ovk = balance_ovk + v_amount,
        parts = parts + GREATEST(0, v_parts),
        buffer_ovk = 0,
        buffer_at = NOW(),
        last_claim_at = NOW(),
        last_sync_at = NOW(),
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk INTO v_balance;

    PERFORM public.bump_counter(v_uid, 'earned', v_amount);
    IF v_gain > 0 THEN
        PERFORM public.bump_counter(v_uid, 'claim', 1);
        SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, v_gain) g;
    END IF;

    RETURN QUERY SELECT v_amount, v_balance, v_gain, v_exp, v_level, v_parts, v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP FUNCTION IF EXISTS public.release_miner(UUID);
CREATE FUNCTION public.release_miner(p_user_miner_id UUID)
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC, exp_gained INTEGER, new_exp BIGINT, new_level INTEGER, parts_gained INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_amount NUMERIC;
    v_cap NUMERIC;
    v_exp_full INTEGER;
    v_tier INTEGER;
    v_lvl INTEGER;
    v_mode TEXT;
    v_gain INTEGER := 0;
    v_parts INTEGER := 0;
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF NOT EXISTS (SELECT 1 FROM user_miners um WHERE um.id = p_user_miner_id AND um.user_id = v_uid) THEN
        PERFORM public.log_security_event(v_uid, 'release_foreign_miner', jsonb_build_object('user_miner_id', p_user_miner_id));
        RETURN;
    END IF;

    SELECT COALESCE(p.pool_mode, 'ovk') INTO v_mode FROM profiles p WHERE p.id = v_uid;

    SELECT s.amount, s.cap, s.exp_full, s.tier, s.upgrade_level INTO v_amount, v_cap, v_exp_full, v_tier, v_lvl
    FROM public.miner_buffer_state(v_uid) s
    WHERE s.user_miner_id = p_user_miner_id;

    v_amount := FLOOR(COALESCE(v_amount, 0) * 100000000) / 100000000;
    IF v_amount <= 0 THEN
        RAISE EXCEPTION 'Буфер майнера пуст — освобождать нечего';
    END IF;

    IF v_cap > 0 THEN
        v_gain := FLOOR(v_exp_full * public.pool_exp_factor(v_mode) * LEAST(1, v_amount / v_cap))::INTEGER;
        IF v_mode = 'parts' THEN
            v_parts := public.miner_release_parts(v_tier, v_lvl, v_amount / v_cap);
        END IF;
    END IF;

    INSERT INTO miner_buffers (user_miner_id, user_id, buffer_ovk, buffer_at, last_release_at)
    VALUES (p_user_miner_id, v_uid, 0, NOW(), NOW())
    ON CONFLICT (user_miner_id) DO UPDATE
    SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NOW();

    UPDATE profiles
    SET balance_ovk = balance_ovk + v_amount,
        parts = parts + GREATEST(0, v_parts),
        last_sync_at = NOW(),
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk, exp, player_level INTO v_balance, v_exp, v_level;

    PERFORM public.bump_counter(v_uid, 'earned', v_amount);
    IF v_gain > 0 THEN
        PERFORM public.bump_counter(v_uid, 'claim', 1);
        SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, v_gain) g;
    END IF;

    RETURN QUERY SELECT v_amount, v_balance, v_gain, v_exp, v_level, v_parts;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.release_full_miners()
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC, exp_gained INTEGER, new_exp BIGINT, new_level INTEGER, parts_gained INTEGER, released_count INTEGER) AS $$
#variable_conflict use_column
DECLARE
    v_uid UUID := auth.uid();
    v_mode TEXT;
    v_ids UUID[];
    v_amount NUMERIC := 0;
    v_gain INTEGER := 0;
    v_parts INTEGER := 0;
    v_count INTEGER := 0;
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT COALESCE(p.pool_mode, 'ovk'), p.exp, p.player_level INTO v_mode, v_exp, v_level FROM profiles p WHERE p.id = v_uid;

    SELECT ARRAY_AGG(s.user_miner_id),
           COALESCE(SUM(FLOOR(s.amount * 100000000) / 100000000), 0),
           COALESCE(SUM(FLOOR(s.exp_full * public.pool_exp_factor(v_mode) * LEAST(1, s.amount / s.cap))), 0),
           COALESCE(SUM(CASE WHEN v_mode = 'parts' THEN public.miner_release_parts(s.tier, s.upgrade_level, s.amount / s.cap) ELSE 0 END), 0),
           COUNT(*)
    INTO v_ids, v_amount, v_gain, v_parts, v_count
    FROM public.miner_buffer_state(v_uid) s
    WHERE s.cap > 0 AND s.amount >= s.cap * 0.999;

    IF v_count = 0 OR v_amount <= 0 THEN
        RAISE EXCEPTION 'Нет заполненных буферов';
    END IF;

    INSERT INTO miner_buffers (user_miner_id, user_id, buffer_ovk, buffer_at, last_release_at)
    SELECT x, v_uid, 0, NOW(), NOW() FROM unnest(v_ids) x
    ON CONFLICT (user_miner_id) DO UPDATE
    SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NOW();

    UPDATE profiles
    SET balance_ovk = balance_ovk + v_amount,
        parts = parts + GREATEST(0, v_parts),
        last_sync_at = NOW(),
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk INTO v_balance;

    PERFORM public.bump_counter(v_uid, 'earned', v_amount);
    IF v_gain > 0 THEN
        PERFORM public.bump_counter(v_uid, 'claim', 1);
        SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, v_gain) g;
    END IF;

    RETURN QUERY SELECT v_amount, v_balance, v_gain, v_exp, v_level, v_parts, v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.service_cost(p_user UUID)
RETURNS NUMERIC AS $$
    SELECT ROUND(GREATEST(0.5, public.player_rate(p_user) * 15), 6);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.cooler_cost(p_level INTEGER)
RETURNS NUMERIC AS $$
    SELECT CASE WHEN COALESCE(p_level, 0) >= 5 THEN NULL ELSE (25 * POWER(6, GREATEST(0, COALESCE(p_level, 0))))::NUMERIC END;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.prestige_required_level(p_prestige INTEGER)
RETURNS INTEGER AS $$
    SELECT (100 + 10 * GREATEST(0, COALESCE(p_prestige, 0)))::INTEGER;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.get_office_systems()
RETURNS TABLE (
    temp NUMERIC,
    heat_mult NUMERIC,
    rack_bonus NUMERIC,
    pool_mode TEXT,
    pool_mode_at TIMESTAMPTZ,
    parts BIGINT,
    prestige_level INTEGER,
    prestige_mult NUMERIC,
    cooling_level INTEGER,
    serviced_at TIMESTAMPTZ,
    system_mult NUMERIC,
    service_cost NUMERIC,
    cooler_cost NUMERIC,
    prestige_required INTEGER,
    server_now TIMESTAMPTZ
) AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;
    RETURN QUERY
    SELECT s.temp, s.heat_mult, s.rack_bonus, s.pool_mode, p.pool_mode_at, p.parts, s.prestige_level, s.prestige_mult,
           p.cooling_level, p.serviced_at, s.system_mult, public.service_cost(v_uid), public.cooler_cost(p.cooling_level),
           public.prestige_required_level(p.prestige_level), NOW()
    FROM public.office_systems(v_uid) s
    CROSS JOIN profiles p
    WHERE p.id = v_uid;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_pool_mode(p_mode TEXT)
RETURNS TABLE (pool_mode TEXT, pool_mode_at TIMESTAMPTZ) AS $$
#variable_conflict use_column
DECLARE
    v_uid UUID := auth.uid();
    v_current TEXT;
    v_at TIMESTAMPTZ;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    IF p_mode IS NULL OR p_mode NOT IN ('ovk', 'exp', 'parts') THEN
        PERFORM public.log_security_event(v_uid, 'bad_pool_mode', jsonb_build_object('mode', p_mode));
        RETURN;
    END IF;
    SELECT p.pool_mode, p.pool_mode_at INTO v_current, v_at FROM profiles p WHERE p.id = v_uid;
    IF v_current = p_mode THEN
        RAISE EXCEPTION 'Этот режим уже включён';
    END IF;
    IF v_at IS NOT NULL AND v_at > NOW() - INTERVAL '10 minutes' THEN
        RAISE EXCEPTION 'Режим можно менять раз в 10 минут';
    END IF;

    PERFORM public.settle_buffer(v_uid);
    UPDATE profiles SET pool_mode = p_mode, pool_mode_at = NOW(), updated_at = NOW() WHERE id = v_uid;
    RETURN QUERY SELECT p_mode, NOW();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.service_office(p_use_parts BOOLEAN DEFAULT false)
RETURNS TABLE (new_balance NUMERIC, new_parts BIGINT, cost_ovk NUMERIC, cost_parts INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_serviced TIMESTAMPTZ;
    v_balance NUMERIC;
    v_parts BIGINT;
    v_cost NUMERIC := 0;
    v_cost_parts INTEGER := 0;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT p.serviced_at, p.balance_ovk, p.parts INTO v_serviced, v_balance, v_parts FROM profiles p WHERE p.id = v_uid;
    IF v_serviced IS NOT NULL AND v_serviced > NOW() - INTERVAL '5 minutes' THEN
        RAISE EXCEPTION 'Офис уже обслужен — повторить можно через 5 минут';
    END IF;

    IF COALESCE(p_use_parts, false) THEN
        v_cost_parts := 5;
        IF v_parts < v_cost_parts THEN
            RAISE EXCEPTION 'Недостаточно деталей. Нужно: %', v_cost_parts;
        END IF;
    ELSE
        v_cost := public.service_cost(v_uid);
        IF v_balance < v_cost THEN
            RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_cost, 2);
        END IF;
    END IF;

    PERFORM public.settle_buffer(v_uid);
    UPDATE profiles
    SET balance_ovk = balance_ovk - v_cost,
        parts = parts - v_cost_parts,
        serviced_at = NOW(),
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk, parts INTO v_balance, v_parts;

    RETURN QUERY SELECT v_balance, v_parts, v_cost, v_cost_parts;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.buy_cooler()
RETURNS TABLE (new_balance NUMERIC, cooling_level INTEGER, cost NUMERIC) AS $$
#variable_conflict use_column
DECLARE
    v_uid UUID := auth.uid();
    v_level INTEGER;
    v_balance NUMERIC;
    v_cost NUMERIC;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT p.cooling_level, p.balance_ovk INTO v_level, v_balance FROM profiles p WHERE p.id = v_uid;
    v_cost := public.cooler_cost(v_level);
    IF v_cost IS NULL THEN
        RAISE EXCEPTION 'Охлаждение уже максимальное';
    END IF;
    IF v_balance < v_cost THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_cost, 2);
    END IF;

    PERFORM public.settle_buffer(v_uid);
    UPDATE profiles
    SET balance_ovk = balance_ovk - v_cost,
        cooling_level = v_level + 1,
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk INTO v_balance;

    RETURN QUERY SELECT v_balance, v_level + 1, v_cost;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.disassemble_miners(p_ids UUID[])
RETURNS TABLE (parts_gained INTEGER, new_parts BIGINT, removed INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_ids UUID[];
    v_found INTEGER;
    v_gain INTEGER;
    v_parts BIGINT;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    v_ids := ARRAY(SELECT DISTINCT unnest(COALESCE(p_ids, ARRAY[]::UUID[])));
    IF array_length(v_ids, 1) IS NULL OR array_length(v_ids, 1) > 50 THEN
        RAISE EXCEPTION 'Выберите от 1 до 50 майнеров';
    END IF;

    PERFORM 1 FROM user_miners um WHERE um.id = ANY(v_ids) FOR UPDATE;

    SELECT COUNT(*), COALESCE(SUM(public.miner_disassemble_parts(m.tier, um.upgrade_level)), 0)
    INTO v_found, v_gain
    FROM user_miners um
    JOIN miners m ON m.id = um.miner_id
    WHERE um.id = ANY(v_ids) AND um.user_id = v_uid AND um.slot_index IS NULL;

    IF v_found <> array_length(v_ids, 1) THEN
        PERFORM public.log_security_event(v_uid, 'disassemble_invalid', jsonb_build_object('requested', array_length(v_ids, 1), 'valid', v_found));
        RETURN;
    END IF;

    DELETE FROM user_miners um WHERE um.id = ANY(v_ids) AND um.user_id = v_uid AND um.slot_index IS NULL;

    UPDATE profiles SET parts = parts + v_gain, updated_at = NOW()
    WHERE id = v_uid RETURNING parts INTO v_parts;

    RETURN QUERY SELECT v_gain, v_parts, v_found;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.upgrade_miner_with_parts(p_user_miner_id UUID)
RETURNS TABLE (new_level INTEGER, cost_parts INTEGER, new_parts BIGINT, new_exp BIGINT, player_level_after INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_level INTEGER;
    v_tier INTEGER;
    v_parts BIGINT;
    v_cost INTEGER;
    v_exp BIGINT;
    v_plevel INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT um.upgrade_level, m.tier INTO v_level, v_tier
    FROM user_miners um JOIN miners m ON m.id = um.miner_id
    WHERE um.id = p_user_miner_id AND um.user_id = v_uid
    FOR UPDATE OF um;
    IF NOT FOUND THEN
        PERFORM public.log_security_event(v_uid, 'upgrade_foreign_miner', jsonb_build_object('user_miner_id', p_user_miner_id));
        RETURN;
    END IF;
    IF v_level >= 3 THEN
        RAISE EXCEPTION 'Уже максимальный уровень +3';
    END IF;

    v_cost := 10 * GREATEST(1, v_tier) * (v_level + 1);
    SELECT p.parts INTO v_parts FROM profiles p WHERE p.id = v_uid;
    IF v_parts < v_cost THEN
        RAISE EXCEPTION 'Недостаточно деталей. Нужно: %', v_cost;
    END IF;

    UPDATE user_miners SET upgrade_level = v_level + 1 WHERE id = p_user_miner_id;
    UPDATE profiles SET parts = parts - v_cost, updated_at = NOW() WHERE id = v_uid RETURNING parts INTO v_parts;

    PERFORM public.bump_counter(v_uid, 'upgrade', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_plevel FROM public.grant_exp(v_uid, 20 * (v_level + 1)) g;

    RETURN QUERY SELECT v_level + 1, v_cost, v_parts, v_exp, v_plevel;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.auto_fill_slots()
RETURNS TABLE (placed INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_capacity INTEGER;
    v_count INTEGER := 0;
    v_slot INTEGER;
    rec RECORD;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT LEAST(48, GREATEST(0, COALESCE(p.office_slots, 6))) INTO v_capacity FROM profiles p WHERE p.id = v_uid;

    FOR rec IN
        SELECT um.id
        FROM user_miners um JOIN miners m ON m.id = um.miner_id
        WHERE um.user_id = v_uid AND um.slot_index IS NULL
        ORDER BY m.ovk_per_minute * public.miner_upgrade_mult(um.upgrade_level) DESC, um.purchased_at
        FOR UPDATE OF um
    LOOP
        SELECT gs INTO v_slot
        FROM generate_series(0, v_capacity - 1) gs
        WHERE NOT EXISTS (SELECT 1 FROM user_miners x WHERE x.user_id = v_uid AND x.slot_index = gs)
        ORDER BY gs
        LIMIT 1;
        EXIT WHEN v_slot IS NULL;
        UPDATE user_miners SET slot_index = v_slot WHERE id = rec.id;
        v_count := v_count + 1;
        v_slot := NULL;
    END LOOP;

    IF v_count > 0 THEN
        PERFORM public.bump_counter(v_uid, 'place', v_count);
    END IF;
    RETURN QUERY SELECT v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.prestige_migrate()
RETURNS TABLE (prestige_level INTEGER, prestige_mult NUMERIC, new_balance NUMERIC) AS $$
#variable_conflict use_column
DECLARE
    v_uid UUID := auth.uid();
    v_prestige INTEGER;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT p.prestige_level, p.player_level INTO v_prestige, v_level FROM profiles p WHERE p.id = v_uid;
    IF v_prestige >= 10 THEN
        RAISE EXCEPTION 'Достигнут максимальный престиж';
    END IF;
    IF v_level < public.prestige_required_level(v_prestige) THEN
        RAISE EXCEPTION 'Нужен уровень %', public.prestige_required_level(v_prestige);
    END IF;

    UPDATE miner_buffers SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NOW() WHERE user_id = v_uid;
    UPDATE profiles
    SET prestige_level = v_prestige + 1,
        balance_ovk = 1,
        buffer_ovk = 0,
        buffer_at = NOW(),
        serviced_at = NOW(),
        updated_at = NOW()
    WHERE id = v_uid;

    PERFORM public.log_security_event(v_uid, 'prestige', jsonb_build_object('level', v_level, 'prestige', v_prestige + 1));
    RETURN QUERY SELECT v_prestige + 1, (1 + 0.1 * (v_prestige + 1))::NUMERIC, 1::NUMERIC;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_player_card(p_rank INTEGER)
RETURNS TABLE (
    rank BIGINT,
    username TEXT,
    player_level INTEGER,
    exp BIGINT,
    prestige_level INTEGER,
    miners_total INTEGER,
    miners_placed INTEGER,
    best_miner_id INTEGER,
    best_miner_name TEXT,
    best_miner_rarity TEXT,
    rate NUMERIC,
    rooms INTEGER,
    joined_at TIMESTAMPTZ,
    is_me BOOLEAN
) AS $$
#variable_conflict use_column
DECLARE
    v_target UUID;
    v_rank BIGINT;
BEGIN
    IF auth.uid() IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;
    IF p_rank IS NULL OR p_rank < 1 OR p_rank > 100000 THEN
        RAISE EXCEPTION 'Некорректная позиция';
    END IF;

    SELECT r.id, r.rnk INTO v_target, v_rank FROM (
        SELECT p.id, ROW_NUMBER() OVER (ORDER BY p.exp DESC, p.player_level DESC, p.created_at ASC) AS rnk
        FROM profiles p WHERE NOT COALESCE(p.is_banned, false)
    ) r WHERE r.rnk = p_rank;
    IF v_target IS NULL THEN
        RAISE EXCEPTION 'Игрок не найден';
    END IF;

    RETURN QUERY
    SELECT v_rank,
           COALESCE(NULLIF(p.username, ''), 'Майнер-' || LEFT(p.id::TEXT, 4)),
           p.player_level,
           p.exp,
           COALESCE(p.prestige_level, 0),
           (SELECT COUNT(*)::INTEGER FROM user_miners um WHERE um.user_id = p.id),
           (SELECT COUNT(*)::INTEGER FROM user_miners um WHERE um.user_id = p.id AND um.slot_index IS NOT NULL),
           b.id,
           b.name,
           public.miner_rarity_key(b.id, b.rarity),
           ROUND(public.player_rate(p.id), 6),
           1 + (CASE WHEN p.room_2_unlocked THEN 1 ELSE 0 END) + (CASE WHEN p.room_3_unlocked THEN 1 ELSE 0 END),
           p.created_at,
           p.id = auth.uid()
    FROM profiles p
    LEFT JOIN LATERAL (
        SELECT m.id, m.name, m.rarity FROM user_miners um JOIN miners m ON m.id = um.miner_id
        WHERE um.user_id = p.id ORDER BY m.ovk_per_minute DESC LIMIT 1
    ) b ON true
    WHERE p.id = v_target;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.admin_set_systems(p_user UUID, p_parts BIGINT, p_prestige INTEGER, p_cooling INTEGER)
RETURNS VOID AS $$
BEGIN
    IF p_parts IS NOT NULL AND p_parts < 0 THEN
        RAISE EXCEPTION 'Детали не могут быть отрицательными';
    END IF;
    IF p_prestige IS NOT NULL AND p_prestige NOT BETWEEN 0 AND 10 THEN
        RAISE EXCEPTION 'Престиж 0-10';
    END IF;
    IF p_cooling IS NOT NULL AND p_cooling NOT BETWEEN 0 AND 5 THEN
        RAISE EXCEPTION 'Охлаждение 0-5';
    END IF;
    PERFORM public.settle_buffer(p_user);
    UPDATE profiles
    SET parts = COALESCE(p_parts, parts),
        prestige_level = COALESCE(p_prestige, prestige_level),
        cooling_level = COALESCE(p_cooling, cooling_level),
        updated_at = NOW()
    WHERE id = p_user;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.log_security_event(UUID, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rack_ranges(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.rack_bonus_percent(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.office_heat(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.office_systems(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.player_rate(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.miner_buffer_state(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.service_cost(UUID) FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.sync_player_state(p_user_id UUID)
RETURNS TABLE (balance DECIMAL, offline_earnings DECIMAL, minutes_offline DECIMAL) AS $$
DECLARE
    v_last TIMESTAMPTZ;
    v_since TIMESTAMPTZ;
    v_balance DECIMAL;
    v_minutes NUMERIC;
    v_earned NUMERIC := 0;
BEGIN
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
        PERFORM public.log_security_event(auth.uid(), 'sync_foreign_profile', jsonb_build_object('target', p_user_id));
        RETURN;
    END IF;

    SELECT p.last_sync_at, p.balance_ovk INTO v_last, v_balance
    FROM profiles p WHERE p.id = p_user_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_since := LEAST(COALESCE(v_last, NOW()), NOW());
    v_minutes := LEAST(1440, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - v_since)) / 60));

    IF v_minutes > 0 THEN
        SELECT COALESCE(SUM(
                   LEAST(
                       s.rate * v_minutes * 1.5,
                       GREATEST(0, s.amount - LEAST(
                           s.cap,
                           GREATEST(0, COALESCE(mb.buffer_ovk, 0))
                           + s.rate * GREATEST(0, EXTRACT(EPOCH FROM (GREATEST(v_since, COALESCE(mb.buffer_at, v_since)) - COALESCE(mb.buffer_at, v_since))) / 60)
                       ))
                   )
               ), 0)
        INTO v_earned
        FROM public.miner_buffer_state(p_user_id) s
        LEFT JOIN miner_buffers mb ON mb.user_miner_id = s.user_miner_id
        WHERE s.rate > 0;
    END IF;

    UPDATE profiles SET last_sync_at = NOW() WHERE id = p_user_id;

    RETURN QUERY SELECT
        v_balance,
        (FLOOR(GREATEST(0, COALESCE(v_earned, 0)) * 100000000) / 100000000)::DECIMAL,
        v_minutes::DECIMAL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.claim_buffer() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sync_player_state(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.release_miner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.release_full_miners() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_office_systems() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_pool_mode(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.service_office(BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.buy_cooler() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.disassemble_miners(UUID[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.upgrade_miner_with_parts(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.auto_fill_slots() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.prestige_migrate() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_player_card(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_systems(UUID, BIGINT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.claim_buffer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_player_state(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_miner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_full_miners() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_office_systems() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_pool_mode(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.service_office(BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_cooler() TO authenticated;
GRANT EXECUTE ON FUNCTION public.disassemble_miners(UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upgrade_miner_with_parts(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.auto_fill_slots() TO authenticated;
GRANT EXECUTE ON FUNCTION public.prestige_migrate() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_card(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_systems(UUID, BIGINT, INTEGER, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.log_security_event(UUID, TEXT, JSONB) TO service_role;

NOTIFY pgrst, 'reload schema';
