ALTER TABLE public.user_miners ADD COLUMN IF NOT EXISTS upgrade_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.user_miners DROP CONSTRAINT IF EXISTS user_miners_upgrade_level_range;
ALTER TABLE public.user_miners ADD CONSTRAINT user_miners_upgrade_level_range CHECK (upgrade_level BETWEEN 0 AND 3);

ALTER TABLE public.user_generators ADD COLUMN IF NOT EXISTS upgrade_level INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.user_generators DROP CONSTRAINT IF EXISTS user_generators_upgrade_level_range;
ALTER TABLE public.user_generators ADD CONSTRAINT user_generators_upgrade_level_range CHECK (upgrade_level BETWEEN 0 AND 3);

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS player_level INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS exp BIGINT NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS earnings_recorded_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS claim_recorded_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.player_counters (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    period TEXT NOT NULL,
    counter TEXT NOT NULL,
    value NUMERIC NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, period, counter)
);

GRANT SELECT ON public.player_counters TO authenticated;
GRANT ALL ON public.player_counters TO service_role;
ALTER TABLE public.player_counters ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own counters" ON public.player_counters;
CREATE POLICY "Users can view own counters"
    ON public.player_counters FOR SELECT
    USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.player_reward_claims (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    reward_key TEXT NOT NULL,
    period TEXT NOT NULL,
    reward_ovk NUMERIC NOT NULL DEFAULT 0,
    reward_exp INTEGER NOT NULL DEFAULT 0,
    claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, reward_key, period)
);

GRANT SELECT ON public.player_reward_claims TO authenticated;
GRANT ALL ON public.player_reward_claims TO service_role;
ALTER TABLE public.player_reward_claims ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own reward claims" ON public.player_reward_claims;
CREATE POLICY "Users can view own reward claims"
    ON public.player_reward_claims FOR SELECT
    USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.protect_profile_progression()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        NEW.exp := OLD.exp;
        NEW.player_level := OLD.player_level;
        NEW.earnings_recorded_at := OLD.earnings_recorded_at;
        NEW.claim_recorded_at := OLD.claim_recorded_at;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS protect_profile_progression ON public.profiles;
CREATE TRIGGER protect_profile_progression
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_progression();

CREATE OR REPLACE FUNCTION public.protect_upgrade_level()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF TG_OP = 'INSERT' THEN
            NEW.upgrade_level := 0;
        ELSE
            NEW.upgrade_level := OLD.upgrade_level;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS protect_miner_upgrade_level ON public.user_miners;
CREATE TRIGGER protect_miner_upgrade_level
    BEFORE INSERT OR UPDATE ON public.user_miners
    FOR EACH ROW EXECUTE FUNCTION public.protect_upgrade_level();

CREATE OR REPLACE FUNCTION public.protect_user_miner_identity()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        NEW.miner_id := OLD.miner_id;
        NEW.user_id := OLD.user_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS protect_user_miner_identity ON public.user_miners;
CREATE TRIGGER protect_user_miner_identity
    BEFORE UPDATE ON public.user_miners
    FOR EACH ROW EXECUTE FUNCTION public.protect_user_miner_identity();

DROP TRIGGER IF EXISTS protect_generator_upgrade_level ON public.user_generators;
CREATE TRIGGER protect_generator_upgrade_level
    BEFORE INSERT OR UPDATE ON public.user_generators
    FOR EACH ROW EXECUTE FUNCTION public.protect_upgrade_level();

CREATE OR REPLACE FUNCTION public.miner_upgrade_mult(p_level INTEGER)
RETURNS NUMERIC AS $$
    SELECT CASE GREATEST(0, LEAST(3, COALESCE(p_level, 0)))
        WHEN 0 THEN 1.0 WHEN 1 THEN 1.15 WHEN 2 THEN 1.35 ELSE 1.6 END::NUMERIC;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.generator_upgrade_mult(p_level INTEGER)
RETURNS NUMERIC AS $$
    SELECT CASE GREATEST(0, LEAST(3, COALESCE(p_level, 0)))
        WHEN 0 THEN 1.0 WHEN 1 THEN 1.1 WHEN 2 THEN 1.25 ELSE 1.45 END::NUMERIC;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.upgrade_cost_factor(p_level INTEGER)
RETURNS NUMERIC AS $$
    SELECT CASE COALESCE(p_level, 0)
        WHEN 0 THEN 0.5 WHEN 1 THEN 1 WHEN 2 THEN 2 ELSE NULL END::NUMERIC;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.exp_to_next_level(p_level INTEGER)
RETURNS BIGINT AS $$
    SELECT (50 + 20 * GREATEST(0, p_level - 1) + 2 * GREATEST(0, p_level - 1) * GREATEST(0, p_level - 1))::BIGINT;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.level_for_exp(p_exp BIGINT)
RETURNS INTEGER AS $$
DECLARE
    v_level INTEGER := 1;
    v_left BIGINT := GREATEST(0, COALESCE(p_exp, 0));
BEGIN
    WHILE v_level < 200 AND v_left >= public.exp_to_next_level(v_level) LOOP
        v_left := v_left - public.exp_to_next_level(v_level);
        v_level := v_level + 1;
    END LOOP;
    RETURN v_level;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.level_up_reward(p_level INTEGER)
RETURNS NUMERIC AS $$
    SELECT ROUND(p_level * p_level * 0.2, 2);
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.period_key(p_cycle TEXT)
RETURNS TEXT AS $$
    SELECT CASE p_cycle
        WHEN 'daily' THEN 'd:' || to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD')
        WHEN 'weekly' THEN 'w:' || to_char(NOW() AT TIME ZONE 'UTC', 'IYYY-IW')
        WHEN 'monthly' THEN 'm:' || to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM')
        ELSE 'all' END;
$$ LANGUAGE sql STABLE;

CREATE OR REPLACE FUNCTION public.bump_counter(p_user UUID, p_counter TEXT, p_amount NUMERIC)
RETURNS VOID AS $$
DECLARE
    v_period TEXT;
BEGIN
    IF p_amount IS NULL OR p_amount <= 0 THEN
        RETURN;
    END IF;
    FOREACH v_period IN ARRAY ARRAY[
        public.period_key('daily'), public.period_key('weekly'), public.period_key('monthly'), 'all'
    ] LOOP
        INSERT INTO public.player_counters (user_id, period, counter, value, updated_at)
        VALUES (p_user, v_period, p_counter, p_amount, NOW())
        ON CONFLICT (user_id, period, counter)
        DO UPDATE SET value = public.player_counters.value + EXCLUDED.value, updated_at = NOW();
    END LOOP;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.grant_exp(p_user UUID, p_amount BIGINT)
RETURNS TABLE (new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    UPDATE public.profiles
    SET exp = exp + GREATEST(0, COALESCE(p_amount, 0))
    WHERE id = p_user
    RETURNING exp, player_level INTO v_exp, v_level;

    v_level := GREATEST(COALESCE(v_level, 1), public.level_for_exp(v_exp));

    UPDATE public.profiles SET player_level = v_level WHERE id = p_user;

    RETURN QUERY SELECT v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.player_rate(p_user UUID)
RETURNS NUMERIC AS $$
DECLARE
    v_gen_slots INTEGER;
    v_capacity INTEGER;
    v_power_avail NUMERIC := 0;
    v_power_used NUMERIC := 0;
    v_base NUMERIC := 0;
    v_decor NUMERIC := 0;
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

    RETURN v_base * (1 + v_decor / 100);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.calculate_offline_earnings(p_user_id UUID)
RETURNS DECIMAL AS $$
DECLARE
    v_last_sync TIMESTAMPTZ;
    v_minutes NUMERIC;
BEGIN
    SELECT last_sync_at INTO v_last_sync FROM profiles WHERE id = p_user_id;

    IF v_last_sync IS NULL THEN
        RETURN 0;
    END IF;

    v_minutes := GREATEST(0, LEAST(EXTRACT(EPOCH FROM (NOW() - v_last_sync)) / 60, 1440));
    IF v_minutes <= 0 OR to_regprocedure('public.office_buffer(uuid)') IS NOT NULL THEN
        RETURN 0;
    END IF;

    RETURN public.player_rate(p_user_id) * v_minutes * 0.5;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.record_earnings(p_amount NUMERIC, p_is_claim BOOLEAN)
RETURNS TABLE (recorded NUMERIC, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_last TIMESTAMPTZ;
    v_last_claim TIMESTAMPTZ;
    v_minutes NUMERIC;
    v_cap NUMERIC;
    v_amount NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
    v_gain BIGINT := 0;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    IF to_regprocedure('public.claim_buffer()') IS NOT NULL THEN
        RETURN;
    END IF;

    SELECT earnings_recorded_at, claim_recorded_at, exp, player_level
    INTO v_last, v_last_claim, v_exp, v_level
    FROM profiles WHERE id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;

    v_minutes := LEAST(1440, GREATEST(0,
        EXTRACT(EPOCH FROM (NOW() - COALESCE(v_last, NOW() - INTERVAL '1 minute'))) / 60));
    v_cap := public.player_rate(v_uid) * v_minutes * 1.25;
    v_amount := LEAST(GREATEST(COALESCE(p_amount, 0), 0), v_cap);

    UPDATE profiles SET earnings_recorded_at = NOW() WHERE id = v_uid;

    IF v_amount > 0 THEN
        PERFORM public.bump_counter(v_uid, 'earned', v_amount);
    END IF;

    IF p_is_claim AND v_amount > 0
       AND (v_last_claim IS NULL OR v_last_claim < NOW() - INTERVAL '15 seconds') THEN
        UPDATE profiles SET claim_recorded_at = NOW() WHERE id = v_uid;
        PERFORM public.bump_counter(v_uid, 'claim', 1);
        v_gain := 5 + FLOOR(LOG(v_amount + 1) * 5);
    END IF;

    IF v_gain > 0 THEN
        SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, v_gain) g;
    END IF;

    RETURN QUERY SELECT v_amount, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.track_player_event(p_user UUID, p_event TEXT, p_amount NUMERIC, p_exp INTEGER)
RETURNS VOID AS $$
BEGIN
    IF p_event NOT IN ('buy_miner', 'buy_generator', 'merge', 'sell') THEN
        RAISE EXCEPTION 'Unknown event %', p_event;
    END IF;
    PERFORM public.bump_counter(p_user, p_event, GREATEST(0, LEAST(COALESCE(p_amount, 0), 1000)));
    IF COALESCE(p_exp, 0) > 0 THEN
        PERFORM public.grant_exp(p_user, LEAST(p_exp, 500));
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.upgrade_user_miner(p_user_miner_id UUID)
RETURNS TABLE (new_level INTEGER, cost NUMERIC, new_balance NUMERIC, new_exp BIGINT, player_level_after INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_banned BOOLEAN;
    v_balance NUMERIC;
    v_level INTEGER;
    v_miner_id INTEGER;
    v_price NUMERIC;
    v_cost NUMERIC;
    v_exp BIGINT;
    v_plevel INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT COALESCE(is_banned, false), balance_ovk INTO v_banned, v_balance
    FROM profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    IF v_banned THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;

    SELECT um.upgrade_level, um.miner_id INTO v_level, v_miner_id
    FROM user_miners um
    WHERE um.id = p_user_miner_id AND um.user_id = v_uid
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Майнер не найден';
    END IF;
    IF v_level >= 3 THEN
        RAISE EXCEPTION 'Уже максимальный уровень +3';
    END IF;

    SELECT price_ovk INTO v_price FROM miners WHERE id = v_miner_id;
    v_cost := ROUND(COALESCE(v_price, 0) * public.upgrade_cost_factor(v_level), 6);

    IF v_balance < v_cost THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_cost, 2);
    END IF;

    UPDATE user_miners SET upgrade_level = v_level + 1 WHERE id = p_user_miner_id;
    UPDATE profiles SET balance_ovk = balance_ovk - v_cost, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    PERFORM public.bump_counter(v_uid, 'upgrade', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_plevel FROM public.grant_exp(v_uid, 20 * (v_level + 1)) g;

    RETURN QUERY SELECT v_level + 1, v_cost, v_balance, v_exp, v_plevel;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.upgrade_user_generator(p_user_generator_id UUID)
RETURNS TABLE (new_level INTEGER, cost NUMERIC, new_balance NUMERIC, new_exp BIGINT, player_level_after INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_banned BOOLEAN;
    v_balance NUMERIC;
    v_level INTEGER;
    v_generator_id INTEGER;
    v_price NUMERIC;
    v_cost NUMERIC;
    v_exp BIGINT;
    v_plevel INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT COALESCE(is_banned, false), balance_ovk INTO v_banned, v_balance
    FROM profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    IF v_banned THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;

    SELECT ug.upgrade_level, ug.generator_id INTO v_level, v_generator_id
    FROM user_generators ug
    WHERE ug.id = p_user_generator_id AND ug.user_id = v_uid
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Генератор не найден';
    END IF;
    IF v_level >= 3 THEN
        RAISE EXCEPTION 'Уже максимальный уровень +3';
    END IF;

    SELECT price_ovk INTO v_price FROM generators WHERE id = v_generator_id;
    v_cost := ROUND(GREATEST(COALESCE(v_price, 0), 1) * public.upgrade_cost_factor(v_level), 6);

    IF v_balance < v_cost THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_cost, 2);
    END IF;

    UPDATE user_generators SET upgrade_level = v_level + 1 WHERE id = p_user_generator_id;
    UPDATE profiles SET balance_ovk = balance_ovk - v_cost, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    PERFORM public.bump_counter(v_uid, 'upgrade', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_plevel FROM public.grant_exp(v_uid, 20 * (v_level + 1)) g;

    RETURN QUERY SELECT v_level + 1, v_cost, v_balance, v_exp, v_plevel;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.sell_user_generator(p_user_generator_id UUID)
RETURNS TABLE (sold_amount NUMERIC, new_balance NUMERIC, generator_name TEXT, freed_slot INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_banned BOOLEAN;
    v_generator_id INTEGER;
    v_slot INTEGER;
    v_price NUMERIC;
    v_name TEXT;
    v_amount NUMERIC;
    v_balance NUMERIC;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT COALESCE(is_banned, false) INTO v_banned FROM profiles WHERE id = v_uid FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    IF v_banned THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;

    SELECT ug.generator_id, ug.slot_index INTO v_generator_id, v_slot
    FROM user_generators ug
    WHERE ug.id = p_user_generator_id AND ug.user_id = v_uid
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Генератор не найден или уже продан';
    END IF;

    SELECT price_ovk, name INTO v_price, v_name FROM generators WHERE id = v_generator_id;
    v_amount := ROUND(COALESCE(v_price, 0) * 0.5, 6);

    DELETE FROM user_generators WHERE id = p_user_generator_id AND user_id = v_uid;
    UPDATE profiles SET balance_ovk = balance_ovk + v_amount, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    PERFORM public.bump_counter(v_uid, 'sell', 1);

    RETURN QUERY SELECT v_amount, v_balance, v_name, v_slot;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.mission_def(p_key TEXT)
RETURNS TABLE (cycle TEXT, counter TEXT, target NUMERIC, reward_ovk NUMERIC, reward_exp INTEGER) AS $$
    SELECT d.cycle, d.counter, d.target, d.reward_ovk, d.reward_exp FROM (VALUES
        ('d_buy_miner', 'daily', 'buy_miner', 1::NUMERIC, 3::NUMERIC, 20),
        ('d_claim', 'daily', 'claim', 3::NUMERIC, 2::NUMERIC, 15),
        ('d_earn', 'daily', 'earned', 50::NUMERIC, 5::NUMERIC, 25),
        ('d_upgrade', 'daily', 'upgrade', 1::NUMERIC, 5::NUMERIC, 30),
        ('w_buy_miner', 'weekly', 'buy_miner', 10::NUMERIC, 30::NUMERIC, 150),
        ('w_claim', 'weekly', 'claim', 20::NUMERIC, 20::NUMERIC, 120),
        ('w_upgrade', 'weekly', 'upgrade', 5::NUMERIC, 40::NUMERIC, 200),
        ('w_earn', 'weekly', 'earned', 1000::NUMERIC, 60::NUMERIC, 250),
        ('w_buy_generator', 'weekly', 'buy_generator', 2::NUMERIC, 25::NUMERIC, 120),
        ('m_buy_miner', 'monthly', 'buy_miner', 40::NUMERIC, 200::NUMERIC, 800),
        ('m_upgrade', 'monthly', 'upgrade', 20::NUMERIC, 250::NUMERIC, 1000),
        ('m_earn', 'monthly', 'earned', 20000::NUMERIC, 500::NUMERIC, 1500),
        ('m_merge', 'monthly', 'merge', 5::NUMERIC, 150::NUMERIC, 700),
        ('m_claim', 'monthly', 'claim', 80::NUMERIC, 120::NUMERIC, 600)
    ) AS d(key, cycle, counter, target, reward_ovk, reward_exp) WHERE d.key = p_key;
$$ LANGUAGE sql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.achievement_def(p_key TEXT, p_tier INTEGER)
RETURNS TABLE (metric TEXT, target NUMERIC, reward_ovk NUMERIC, reward_exp INTEGER) AS $$
    SELECT d.metric, d.target, d.reward_ovk, d.reward_exp FROM (VALUES
        ('miners', 1, 'miners_owned', 1::NUMERIC, 1::NUMERIC, 10),
        ('miners', 2, 'miners_owned', 10::NUMERIC, 10::NUMERIC, 50),
        ('miners', 3, 'miners_owned', 25::NUMERIC, 40::NUMERIC, 150),
        ('miners', 4, 'miners_owned', 50::NUMERIC, 120::NUMERIC, 400),
        ('miners', 5, 'miners_owned', 100::NUMERIC, 400::NUMERIC, 1000),
        ('generators', 1, 'generators_owned', 1::NUMERIC, 5::NUMERIC, 20),
        ('generators', 2, 'generators_owned', 2::NUMERIC, 25::NUMERIC, 80),
        ('generators', 3, 'generators_owned', 4::NUMERIC, 100::NUMERIC, 250),
        ('rgb', 1, 'miners_rgb', 1::NUMERIC, 30::NUMERIC, 100),
        ('rgb', 2, 'miners_rgb', 5::NUMERIC, 150::NUMERIC, 400),
        ('rgb', 3, 'miners_rgb', 15::NUMERIC, 600::NUMERIC, 1200),
        ('rgb', 4, 'miners_rgb', 30::NUMERIC, 2000::NUMERIC, 3000),
        ('claims', 1, 'claims_total', 10::NUMERIC, 5::NUMERIC, 30),
        ('claims', 2, 'claims_total', 100::NUMERIC, 50::NUMERIC, 200),
        ('claims', 3, 'claims_total', 500::NUMERIC, 300::NUMERIC, 800),
        ('claims', 4, 'claims_total', 2000::NUMERIC, 1500::NUMERIC, 2500),
        ('level', 1, 'player_level', 5::NUMERIC, 10::NUMERIC, 0),
        ('level', 2, 'player_level', 10::NUMERIC, 50::NUMERIC, 0),
        ('level', 3, 'player_level', 25::NUMERIC, 250::NUMERIC, 0),
        ('level', 4, 'player_level', 50::NUMERIC, 1500::NUMERIC, 0),
        ('level', 5, 'player_level', 100::NUMERIC, 10000::NUMERIC, 0),
        ('earned', 1, 'earned_total', 100::NUMERIC, 10::NUMERIC, 50),
        ('earned', 2, 'earned_total', 10000::NUMERIC, 200::NUMERIC, 400),
        ('earned', 3, 'earned_total', 1000000::NUMERIC, 5000::NUMERIC, 2000),
        ('earned', 4, 'earned_total', 100000000::NUMERIC, 100000::NUMERIC, 8000)
    ) AS d(key, tier, metric, target, reward_ovk, reward_exp) WHERE d.key = p_key AND d.tier = p_tier;
$$ LANGUAGE sql IMMUTABLE SET search_path = public;

CREATE OR REPLACE FUNCTION public.achievement_metric(p_user UUID, p_metric TEXT)
RETURNS NUMERIC AS $$
DECLARE
    v_value NUMERIC := 0;
BEGIN
    IF p_metric = 'miners_owned' THEN
        SELECT COUNT(*) INTO v_value FROM user_miners WHERE user_id = p_user;
    ELSIF p_metric = 'generators_owned' THEN
        SELECT COUNT(*) INTO v_value FROM user_generators WHERE user_id = p_user;
    ELSIF p_metric = 'miners_rgb' THEN
        SELECT COUNT(*) INTO v_value FROM user_miners WHERE user_id = p_user AND upgrade_level >= 3;
    ELSIF p_metric = 'claims_total' THEN
        SELECT COALESCE(MAX(value), 0) INTO v_value FROM player_counters
        WHERE user_id = p_user AND period = 'all' AND counter = 'claim';
    ELSIF p_metric = 'earned_total' THEN
        SELECT COALESCE(MAX(value), 0) INTO v_value FROM player_counters
        WHERE user_id = p_user AND period = 'all' AND counter = 'earned';
    ELSIF p_metric = 'player_level' THEN
        SELECT COALESCE(player_level, 1) INTO v_value FROM profiles WHERE id = p_user;
    END IF;
    RETURN COALESCE(v_value, 0);
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.apply_reward_claim(
    p_user UUID, p_reward_key TEXT, p_period TEXT, p_ovk NUMERIC, p_exp INTEGER
)
RETURNS TABLE (new_balance NUMERIC, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    BEGIN
        INSERT INTO player_reward_claims (user_id, reward_key, period, reward_ovk, reward_exp)
        VALUES (p_user, p_reward_key, p_period, COALESCE(p_ovk, 0), COALESCE(p_exp, 0));
    EXCEPTION WHEN unique_violation THEN
        RAISE EXCEPTION 'Награда уже получена';
    END;

    UPDATE profiles SET balance_ovk = balance_ovk + COALESCE(p_ovk, 0), updated_at = NOW()
    WHERE id = p_user RETURNING balance_ovk, exp, player_level INTO v_balance, v_exp, v_level;

    IF COALESCE(p_exp, 0) > 0 THEN
        SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(p_user, p_exp) g;
    END IF;

    RETURN QUERY SELECT v_balance, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.lock_active_profile(p_user UUID)
RETURNS VOID AS $$
DECLARE
    v_banned BOOLEAN;
BEGIN
    IF p_user IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;
    SELECT COALESCE(is_banned, false) INTO v_banned FROM profiles WHERE id = p_user FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    IF v_banned THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.claim_mission(p_key TEXT)
RETURNS TABLE (new_balance NUMERIC, new_exp BIGINT, new_level INTEGER, reward_ovk NUMERIC, reward_exp INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_def RECORD;
    v_period TEXT;
    v_value NUMERIC;
    v_res RECORD;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT * INTO v_def FROM public.mission_def(p_key);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Миссия не найдена';
    END IF;

    v_period := public.period_key(v_def.cycle);

    SELECT COALESCE(MAX(pc.value), 0) INTO v_value FROM player_counters pc
    WHERE pc.user_id = v_uid AND pc.period = v_period AND pc.counter = v_def.counter;

    IF v_value < v_def.target THEN
        RAISE EXCEPTION 'Миссия ещё не выполнена';
    END IF;

    SELECT * INTO v_res FROM public.apply_reward_claim(v_uid, 'mission:' || p_key, v_period, v_def.reward_ovk, v_def.reward_exp);

    RETURN QUERY SELECT v_res.new_balance, v_res.new_exp, v_res.new_level, v_def.reward_ovk, v_def.reward_exp;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.claim_achievement(p_key TEXT, p_tier INTEGER)
RETURNS TABLE (new_balance NUMERIC, new_exp BIGINT, new_level INTEGER, reward_ovk NUMERIC, reward_exp INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_def RECORD;
    v_value NUMERIC;
    v_res RECORD;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT * INTO v_def FROM public.achievement_def(p_key, p_tier);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Достижение не найдено';
    END IF;

    v_value := public.achievement_metric(v_uid, v_def.metric);
    IF v_value < v_def.target THEN
        RAISE EXCEPTION 'Достижение ещё не открыто';
    END IF;

    SELECT * INTO v_res FROM public.apply_reward_claim(v_uid, 'ach:' || p_key || ':' || p_tier, 'all', v_def.reward_ovk, v_def.reward_exp);

    RETURN QUERY SELECT v_res.new_balance, v_res.new_exp, v_res.new_level, v_def.reward_ovk, v_def.reward_exp;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.claim_level_reward(p_level INTEGER)
RETURNS TABLE (new_balance NUMERIC, new_exp BIGINT, new_level INTEGER, reward_ovk NUMERIC, reward_exp INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_level INTEGER;
    v_reward NUMERIC;
    v_res RECORD;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT GREATEST(COALESCE(p.player_level, 1), public.level_for_exp(p.exp)) INTO v_level
    FROM profiles p WHERE p.id = v_uid;

    IF p_level IS NULL OR p_level < 2 OR p_level > v_level THEN
        RAISE EXCEPTION 'Уровень ещё не достигнут';
    END IF;

    v_reward := public.level_up_reward(p_level);
    SELECT * INTO v_res FROM public.apply_reward_claim(v_uid, 'level:' || p_level, 'all', v_reward, 0);

    RETURN QUERY SELECT v_res.new_balance, v_res.new_exp, v_res.new_level, v_reward, 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_progression()
RETURNS JSONB AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_periods JSONB;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    v_periods := jsonb_build_object(
        'daily', public.period_key('daily'),
        'weekly', public.period_key('weekly'),
        'monthly', public.period_key('monthly'),
        'all', 'all'
    );

    RETURN jsonb_build_object(
        'periods', v_periods,
        'counters', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('period', pc.period, 'counter', pc.counter, 'value', pc.value))
            FROM player_counters pc
            WHERE pc.user_id = v_uid
              AND pc.period IN (v_periods->>'daily', v_periods->>'weekly', v_periods->>'monthly', 'all')
        ), '[]'::jsonb),
        'claims', COALESCE((
            SELECT jsonb_agg(jsonb_build_object('key', rc.reward_key, 'period', rc.period))
            FROM player_reward_claims rc
            WHERE rc.user_id = v_uid
              AND rc.period IN (v_periods->>'daily', v_periods->>'weekly', v_periods->>'monthly', 'all')
        ), '[]'::jsonb),
        'metrics', jsonb_build_object(
            'miners_owned', public.achievement_metric(v_uid, 'miners_owned'),
            'generators_owned', public.achievement_metric(v_uid, 'generators_owned'),
            'miners_rgb', public.achievement_metric(v_uid, 'miners_rgb'),
            'claims_total', public.achievement_metric(v_uid, 'claims_total'),
            'earned_total', public.achievement_metric(v_uid, 'earned_total'),
            'player_level', public.achievement_metric(v_uid, 'player_level')
        ),
        'exp', (SELECT exp FROM profiles WHERE id = v_uid),
        'level', (SELECT player_level FROM profiles WHERE id = v_uid)
    );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_leaderboard(p_limit INTEGER DEFAULT 20)
RETURNS TABLE (rank BIGINT, username TEXT, player_level INTEGER, exp BIGINT, is_me BOOLEAN) AS $$
    WITH ranked AS (
        SELECT
            ROW_NUMBER() OVER (ORDER BY p.exp DESC, p.player_level DESC, p.created_at ASC) AS rnk,
            COALESCE(NULLIF(p.username, ''), 'Майнер-' || LEFT(p.id::TEXT, 4)) AS uname,
            p.player_level AS lvl,
            p.exp AS pexp,
            p.id = auth.uid() AS me
        FROM profiles p
        WHERE NOT COALESCE(p.is_banned, false)
    )
    SELECT rnk, uname, lvl, pexp, me FROM ranked
    WHERE rnk <= LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100) OR me
    ORDER BY rnk;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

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

    IF p_miner_id < 1 OR v_target > 100 OR NOT EXISTS (SELECT 1 FROM miners WHERE id = v_target) THEN
        RAISE EXCEPTION 'Этот майнер уже максимального уровня';
    END IF;

    SELECT array_agg(t.id) INTO v_ids
    FROM (
        SELECT um.id FROM user_miners um
        WHERE um.user_id = v_uid
          AND um.miner_id = p_miner_id
          AND um.slot_index IS NULL
        ORDER BY um.upgrade_level, um.purchased_at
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

CREATE OR REPLACE FUNCTION public.merge_into_miner(p_main_id UUID, p_donor_ids UUID[])
RETURNS TABLE (main_id UUID, new_miner_id INTEGER, slot_index INTEGER, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_miner_id INTEGER;
    v_slot INTEGER;
    v_target INTEGER;
    v_count INTEGER;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF p_main_id IS NULL OR p_donor_ids IS NULL OR COALESCE(array_length(p_donor_ids, 1), 0) <> 2 THEN
        RAISE EXCEPTION 'Для слияния нужно ровно 2 донора';
    END IF;

    IF p_donor_ids[1] IS NULL OR p_donor_ids[2] IS NULL OR p_donor_ids[1] = p_donor_ids[2] THEN
        RAISE EXCEPTION 'Доноры должны быть разными майнерами';
    END IF;

    IF p_main_id = ANY(p_donor_ids) THEN
        RAISE EXCEPTION 'Основной майнер не может быть донором';
    END IF;

    SELECT um.miner_id, um.slot_index INTO v_miner_id, v_slot
    FROM user_miners um
    WHERE um.id = p_main_id AND um.user_id = v_uid
    FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Основной майнер не найден';
    END IF;

    v_target := v_miner_id + 10;
    IF v_target > 100 OR NOT EXISTS (SELECT 1 FROM miners WHERE id = v_target) THEN
        RAISE EXCEPTION 'Этот майнер уже максимального уровня';
    END IF;

    SELECT COUNT(*) INTO v_count
    FROM (
        SELECT um.id FROM user_miners um
        WHERE um.id = ANY(p_donor_ids)
          AND um.user_id = v_uid
          AND um.miner_id = v_miner_id
        FOR UPDATE
    ) d;
    IF v_count <> 2 THEN
        RAISE EXCEPTION 'Доноры не найдены или не совпадают с основным майнером';
    END IF;

    DELETE FROM user_miners um
    WHERE um.id = ANY(p_donor_ids) AND um.user_id = v_uid AND um.miner_id = v_miner_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 2 THEN
        RAISE EXCEPTION 'Не удалось списать доноров';
    END IF;

    UPDATE user_miners um
    SET miner_id = v_target, upgrade_level = 0
    WHERE um.id = p_main_id AND um.user_id = v_uid;

    PERFORM public.bump_counter(v_uid, 'merge', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, 40) g;

    RETURN QUERY SELECT p_main_id, v_target, v_slot, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.bump_counter(UUID, TEXT, NUMERIC) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.grant_exp(UUID, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.apply_reward_claim(UUID, TEXT, TEXT, NUMERIC, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.lock_active_profile(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.track_player_event(UUID, TEXT, NUMERIC, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.player_rate(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.achievement_metric(UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_player_event(UUID, TEXT, NUMERIC, INTEGER) TO service_role;

REVOKE ALL ON FUNCTION public.record_earnings(NUMERIC, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.upgrade_user_miner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.upgrade_user_generator(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sell_user_generator(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_mission(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_achievement(TEXT, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_level_reward(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_progression() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_leaderboard(INTEGER) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.record_earnings(NUMERIC, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upgrade_user_miner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.upgrade_user_generator(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sell_user_generator(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_mission(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_achievement(TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_level_reward(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_progression() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_leaderboard(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_offline_earnings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_miners(INTEGER) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.merge_miners(INTEGER) FROM anon;
REVOKE ALL ON FUNCTION public.merge_into_miner(UUID, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_into_miner(UUID, UUID[]) TO authenticated;
