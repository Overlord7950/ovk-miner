ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS buffer_ovk NUMERIC(30, 8) NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS buffer_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS boost_until TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS boost_ready_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS last_claim_at TIMESTAMPTZ;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS room_2_unlocked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS room_3_unlocked BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS current_room INTEGER NOT NULL DEFAULT 1;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS unlocked_gen_slots INTEGER NOT NULL DEFAULT 1;

UPDATE public.profiles SET buffer_ovk = 0 WHERE buffer_ovk < 0;
UPDATE public.profiles SET unlocked_gen_slots = LEAST(4, GREATEST(1, unlocked_gen_slots))
WHERE unlocked_gen_slots NOT BETWEEN 1 AND 4;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_buffer_nonneg;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_buffer_nonneg CHECK (buffer_ovk >= 0);
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_balance_nonneg;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_balance_nonneg CHECK (balance_ovk >= 0) NOT VALID;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_gen_slots_range;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_gen_slots_range CHECK (unlocked_gen_slots BETWEEN 1 AND 4);

DO $$
BEGIN
    IF to_regclass('public.user_miners_user_slot_key') IS NULL
       AND NOT EXISTS (
           SELECT 1 FROM public.user_miners
           WHERE slot_index IS NOT NULL
           GROUP BY user_id, slot_index HAVING COUNT(*) > 1
       ) THEN
        CREATE UNIQUE INDEX user_miners_user_slot_key ON public.user_miners (user_id, slot_index) WHERE slot_index IS NOT NULL;
    END IF;
    IF to_regclass('public.user_generators_slot_key') IS NULL
       AND NOT EXISTS (
           SELECT 1 FROM public.user_generators
           GROUP BY user_id, slot_index HAVING COUNT(*) > 1
       ) THEN
        CREATE UNIQUE INDEX user_generators_slot_key ON public.user_generators (user_id, slot_index);
    END IF;
END $$;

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

CREATE OR REPLACE FUNCTION public.office_buffer(p_user UUID)
RETURNS TABLE (amount NUMERIC, rate NUMERIC, cap NUMERIC, accrued_from TIMESTAMPTZ) AS $$
DECLARE
    v_buf NUMERIC;
    v_at TIMESTAMPTZ;
    v_boost TIMESTAMPTZ;
    v_rate NUMERIC;
    v_cap NUMERIC;
    v_minutes NUMERIC;
    v_overlap NUMERIC := 0;
BEGIN
    SELECT GREATEST(0, COALESCE(p.buffer_ovk, 0)), LEAST(COALESCE(p.buffer_at, NOW()), NOW()), p.boost_until
    INTO v_buf, v_at, v_boost
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_rate := public.player_rate(p_user);
    v_cap := v_rate * 360;
    v_minutes := GREATEST(0, EXTRACT(EPOCH FROM (NOW() - v_at)) / 60);
    IF v_boost IS NOT NULL THEN
        v_overlap := GREATEST(0, EXTRACT(EPOCH FROM (LEAST(v_boost, NOW()) - GREATEST(v_boost - INTERVAL '2 minutes', v_at))) / 60);
    END IF;

    RETURN QUERY SELECT
        GREATEST(v_buf, LEAST(v_cap, v_buf + v_rate * (v_minutes + 0.5 * v_overlap))),
        v_rate,
        v_cap,
        v_at;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.settle_buffer(p_user UUID)
RETURNS VOID AS $$
DECLARE
    v_amount NUMERIC;
BEGIN
    PERFORM 1 FROM profiles WHERE id = p_user FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    SELECT b.amount INTO v_amount FROM public.office_buffer(p_user) b;
    UPDATE profiles SET buffer_ovk = COALESCE(v_amount, 0), buffer_at = NOW() WHERE id = p_user;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.settle_buffer_on_change()
RETURNS TRIGGER AS $$
DECLARE
    v_user UUID;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_user := OLD.user_id;
    ELSE
        v_user := NEW.user_id;
    END IF;

    IF pg_trigger_depth() <= 1 THEN
        IF TG_TABLE_NAME = 'user_miners' THEN
            IF TG_OP = 'INSERT' THEN
                IF NEW.slot_index IS NOT NULL THEN
                    PERFORM public.settle_buffer(v_user);
                END IF;
            ELSIF TG_OP = 'DELETE' THEN
                IF OLD.slot_index IS NOT NULL THEN
                    PERFORM public.settle_buffer(v_user);
                END IF;
            ELSIF NEW.slot_index IS DISTINCT FROM OLD.slot_index
               OR NEW.miner_id IS DISTINCT FROM OLD.miner_id
               OR NEW.upgrade_level IS DISTINCT FROM OLD.upgrade_level THEN
                PERFORM public.settle_buffer(v_user);
            END IF;
        ELSE
            PERFORM public.settle_buffer(v_user);
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS settle_buffer_miners ON public.user_miners;
CREATE TRIGGER settle_buffer_miners
    BEFORE INSERT OR UPDATE OR DELETE ON public.user_miners
    FOR EACH ROW EXECUTE FUNCTION public.settle_buffer_on_change();

DROP TRIGGER IF EXISTS settle_buffer_generators ON public.user_generators;
CREATE TRIGGER settle_buffer_generators
    BEFORE INSERT OR UPDATE OR DELETE ON public.user_generators
    FOR EACH ROW EXECUTE FUNCTION public.settle_buffer_on_change();

DO $$
BEGIN
    IF to_regclass('public.user_decor') IS NOT NULL THEN
        DROP TRIGGER IF EXISTS settle_buffer_decor ON public.user_decor;
        CREATE TRIGGER settle_buffer_decor
            BEFORE INSERT OR UPDATE OR DELETE ON public.user_decor
            FOR EACH ROW EXECUTE FUNCTION public.settle_buffer_on_change();
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.guard_client_owned_rows()
RETURNS TRIGGER AS $$
DECLARE
    v_capacity INTEGER;
BEGIN
    IF current_user NOT IN ('authenticated', 'anon') THEN
        IF TG_OP = 'DELETE' THEN
            RETURN OLD;
        END IF;
        RETURN NEW;
    END IF;

    IF TG_TABLE_NAME = 'user_generators' AND TG_OP <> 'DELETE' THEN
        RAISE EXCEPTION 'Генераторы меняются только через магазин';
    END IF;

    IF TG_TABLE_NAME = 'user_miners' THEN
        IF TG_OP = 'INSERT' THEN
            RAISE EXCEPTION 'Майнеры покупаются только через магазин';
        END IF;
        IF TG_OP = 'UPDATE' AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.miner_id IS DISTINCT FROM OLD.miner_id) THEN
            RAISE EXCEPTION 'Нельзя менять владельца или модель майнера';
        END IF;
        IF TG_OP = 'UPDATE' AND NEW.slot_index IS NOT NULL THEN
            v_capacity := 48;
            IF NEW.slot_index < 0 OR NEW.slot_index >= v_capacity THEN
                RAISE EXCEPTION 'Слот вне стеллажей';
            END IF;
            IF EXISTS (
                SELECT 1 FROM user_miners
                WHERE user_id = NEW.user_id AND slot_index = NEW.slot_index AND id <> NEW.id
            ) THEN
                RAISE EXCEPTION 'Слот уже занят' USING ERRCODE = 'unique_violation';
            END IF;
        END IF;
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS guard_client_miners ON public.user_miners;
CREATE TRIGGER guard_client_miners
    BEFORE INSERT OR UPDATE OR DELETE ON public.user_miners
    FOR EACH ROW EXECUTE FUNCTION public.guard_client_owned_rows();

DROP TRIGGER IF EXISTS guard_client_generators ON public.user_generators;
CREATE TRIGGER guard_client_generators
    BEFORE INSERT OR UPDATE OR DELETE ON public.user_generators
    FOR EACH ROW EXECUTE FUNCTION public.guard_client_owned_rows();

CREATE OR REPLACE FUNCTION public.protect_profile_economy()
RETURNS TRIGGER AS $$
DECLARE
    v_amount NUMERIC;
BEGIN
    IF TG_OP = 'INSERT' THEN
        IF current_user IN ('authenticated', 'anon') THEN
            NEW.balance_ovk := LEAST(COALESCE(NEW.balance_ovk, 1), 1);
            NEW.buffer_ovk := 0;
            NEW.buffer_at := NOW();
            NEW.boost_until := NULL;
            NEW.boost_ready_at := NULL;
            NEW.last_claim_at := NULL;
            NEW.office_slots := 6;
            NEW.unlocked_gen_slots := 1;
            NEW.room_2_unlocked := false;
            NEW.room_3_unlocked := false;
            NEW.current_room := 1;
            NEW.role := 'user';
            NEW.is_banned := false;
        END IF;
        RETURN NEW;
    END IF;

    IF current_user IN ('authenticated', 'anon') THEN
        IF NEW.balance_ovk > OLD.balance_ovk THEN
            NEW.balance_ovk := OLD.balance_ovk;
        END IF;
        NEW.buffer_ovk := OLD.buffer_ovk;
        NEW.buffer_at := OLD.buffer_at;
        NEW.boost_until := OLD.boost_until;
        NEW.boost_ready_at := OLD.boost_ready_at;
        NEW.last_claim_at := OLD.last_claim_at;
        NEW.office_slots := OLD.office_slots;
        NEW.unlocked_gen_slots := OLD.unlocked_gen_slots;
        NEW.room_2_unlocked := OLD.room_2_unlocked;
        NEW.room_3_unlocked := OLD.room_3_unlocked;
        NEW.role := OLD.role;
        NEW.is_banned := OLD.is_banned;
        IF NEW.current_room NOT IN (1, 2, 3)
           OR (NEW.current_room = 2 AND NOT OLD.room_2_unlocked)
           OR (NEW.current_room = 3 AND NOT OLD.room_3_unlocked) THEN
            NEW.current_room := OLD.current_room;
        END IF;
    END IF;

    IF NEW.unlocked_gen_slots IS DISTINCT FROM OLD.unlocked_gen_slots
       OR NEW.office_slots IS DISTINCT FROM OLD.office_slots THEN
        SELECT b.amount INTO v_amount FROM public.office_buffer(OLD.id) b;
        NEW.buffer_ovk := COALESCE(v_amount, OLD.buffer_ovk);
        NEW.buffer_at := NOW();
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS protect_profile_economy ON public.profiles;
CREATE TRIGGER protect_profile_economy
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_economy();

DO $$
BEGIN
    IF (
        SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name IN ('rack_count', 'rack_layout')
    ) = 2 THEN
        EXECUTE $f$
            CREATE OR REPLACE FUNCTION public.protect_profile_racks()
            RETURNS TRIGGER AS $b$
            BEGIN
                IF current_user IN ('authenticated', 'anon') THEN
                    IF TG_OP = 'INSERT' THEN
                        NEW.rack_count := 1;
                        NEW.rack_layout := '[]'::jsonb;
                    ELSE
                        NEW.rack_count := OLD.rack_count;
                        NEW.rack_layout := OLD.rack_layout;
                    END IF;
                END IF;
                RETURN NEW;
            END;
            $b$ LANGUAGE plpgsql SET search_path = public
        $f$;
        DROP TRIGGER IF EXISTS protect_profile_racks ON public.profiles;
        CREATE TRIGGER protect_profile_racks
            BEFORE INSERT OR UPDATE ON public.profiles
            FOR EACH ROW EXECUTE FUNCTION public.protect_profile_racks();
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.calculate_offline_earnings(p_user_id UUID)
RETURNS DECIMAL AS $$
BEGIN
    RETURN 0;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.sync_player_state(p_user_id UUID)
RETURNS TABLE (balance DECIMAL, offline_earnings DECIMAL, minutes_offline DECIMAL) AS $$
DECLARE
    v_last TIMESTAMPTZ;
    v_balance DECIMAL;
    v_minutes NUMERIC;
    v_amount NUMERIC;
    v_rate NUMERIC;
BEGIN
    IF auth.uid() IS NOT NULL AND auth.uid() <> p_user_id THEN
        RAISE EXCEPTION 'Нет доступа';
    END IF;

    SELECT p.last_sync_at, p.balance_ovk INTO v_last, v_balance
    FROM profiles p WHERE p.id = p_user_id
    FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    v_minutes := LEAST(1440, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - COALESCE(v_last, NOW()))) / 60));
    SELECT b.amount, b.rate INTO v_amount, v_rate FROM public.office_buffer(p_user_id) b;

    UPDATE profiles SET last_sync_at = NOW() WHERE id = p_user_id;

    RETURN QUERY SELECT
        v_balance,
        LEAST(COALESCE(v_amount, 0), COALESCE(v_rate, 0) * v_minutes)::DECIMAL,
        v_minutes::DECIMAL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_office_state()
RETURNS TABLE (
    amount NUMERIC,
    rate NUMERIC,
    cap NUMERIC,
    balance NUMERIC,
    boost_until TIMESTAMPTZ,
    boost_ready_at TIMESTAMPTZ,
    last_claim_at TIMESTAMPTZ,
    server_now TIMESTAMPTZ
) AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;
    RETURN QUERY
    SELECT b.amount, b.rate, b.cap, p.balance_ovk, p.boost_until, p.boost_ready_at, p.last_claim_at, NOW()
    FROM public.office_buffer(v_uid) b
    CROSS JOIN profiles p
    WHERE p.id = v_uid;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.claim_buffer()
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC, exp_gained INTEGER, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_amount NUMERIC;
    v_last TIMESTAMPTZ;
    v_tier NUMERIC;
    v_capacity INTEGER;
    v_gain INTEGER := 0;
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT b.amount INTO v_amount FROM public.office_buffer(v_uid) b;
    v_amount := FLOOR(COALESCE(v_amount, 0) * 100000000) / 100000000;
    IF v_amount <= 0 THEN
        RAISE EXCEPTION 'Буфер пуст — нечего собирать';
    END IF;

    SELECT p.last_claim_at, p.exp, p.player_level, LEAST(48, GREATEST(0, COALESCE(p.office_slots, 6)))
    INTO v_last, v_exp, v_level, v_capacity
    FROM profiles p WHERE p.id = v_uid;

    SELECT COALESCE(AVG(m.tier), 1) INTO v_tier
    FROM user_miners um JOIN miners m ON m.id = um.miner_id
    WHERE um.user_id = v_uid AND um.slot_index IS NOT NULL AND um.slot_index < v_capacity;

    IF v_last IS NULL OR v_last < NOW() - INTERVAL '30 seconds' THEN
        v_gain := LEAST(500, 5 + FLOOR(LOG(v_amount + 1) * 5) + ROUND(v_tier * 3))::INTEGER;
    END IF;

    UPDATE profiles
    SET balance_ovk = balance_ovk + v_amount,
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

    RETURN QUERY SELECT v_amount, v_balance, v_gain, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.activate_boost()
RETURNS TABLE (boost_until TIMESTAMPTZ, boost_ready_at TIMESTAMPTZ) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_ready TIMESTAMPTZ;
    v_until TIMESTAMPTZ;
    v_next TIMESTAMPTZ;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT p.boost_ready_at INTO v_ready FROM profiles p WHERE p.id = v_uid;
    IF v_ready IS NOT NULL AND v_ready > NOW() THEN
        RAISE EXCEPTION 'Буст перезаряжается';
    END IF;
    IF public.player_rate(v_uid) <= 0 THEN
        RAISE EXCEPTION 'Нет работающих майнеров';
    END IF;

    PERFORM public.settle_buffer(v_uid);

    v_until := NOW() + INTERVAL '2 minutes';
    v_next := NOW() + INTERVAL '30 minutes';
    UPDATE profiles SET boost_until = v_until, boost_ready_at = v_next WHERE id = v_uid;

    RETURN QUERY SELECT v_until, v_next;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.buy_miner(p_miner_id INTEGER)
RETURNS TABLE (new_balance NUMERIC, user_miner_id UUID, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_miner RECORD;
    v_balance NUMERIC;
    v_id UUID;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT m.id, m.price_ovk, m.tier INTO v_miner
    FROM miners m
    WHERE m.id = p_miner_id
      AND COALESCE((to_jsonb(m) ->> 'is_active')::BOOLEAN, true)
      AND (m.id >= 101 OR m.id IN (1, 5, 9, 10, 14, 18, 19, 23, 27, 28, 32, 36, 37, 41, 45, 46, 50, 54,
                                   55, 59, 63, 64, 68, 72, 73, 77, 81, 82, 86, 90, 91, 95, 99, 100));
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Этот майнер сейчас недоступен в магазине';
    END IF;

    SELECT p.balance_ovk INTO v_balance FROM profiles p WHERE p.id = v_uid;
    IF v_balance < v_miner.price_ovk THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_miner.price_ovk, 2);
    END IF;

    UPDATE profiles SET balance_ovk = balance_ovk - v_miner.price_ovk, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    INSERT INTO user_miners (user_id, miner_id, slot_index)
    VALUES (v_uid, v_miner.id, NULL)
    RETURNING id INTO v_id;

    PERFORM public.bump_counter(v_uid, 'buy_miner', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_level
    FROM public.grant_exp(v_uid, 10 + 5 * COALESCE(v_miner.tier, 1)) g;

    RETURN QUERY SELECT v_balance, v_id, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.buy_generator(p_generator_id INTEGER, p_slot INTEGER)
RETURNS TABLE (new_balance NUMERIC, user_generator_id UUID, slot_index INTEGER, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_gen RECORD;
    v_slots INTEGER;
    v_slot INTEGER := p_slot;
    v_balance NUMERIC;
    v_id UUID;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT g.id, g.price_ovk, g.name INTO v_gen FROM generators g WHERE g.id = p_generator_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Генератор не найден';
    END IF;

    SELECT LEAST(4, GREATEST(1, COALESCE(p.unlocked_gen_slots, 1))), p.balance_ovk INTO v_slots, v_balance
    FROM profiles p WHERE p.id = v_uid;

    IF v_slot IS NULL THEN
        SELECT s INTO v_slot FROM generate_series(1, v_slots) s
        WHERE NOT EXISTS (SELECT 1 FROM user_generators ug WHERE ug.user_id = v_uid AND ug.slot_index = s)
        ORDER BY s LIMIT 1;
        IF v_slot IS NULL THEN
            RAISE EXCEPTION 'Нет свободных слотов для генератора';
        END IF;
    END IF;

    IF v_slot < 1 OR v_slot > v_slots THEN
        RAISE EXCEPTION 'Слот не разблокирован';
    END IF;

    IF v_balance < v_gen.price_ovk THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_gen.price_ovk, 2);
    END IF;

    PERFORM 1 FROM user_generators ug WHERE ug.user_id = v_uid AND ug.slot_index = v_slot FOR UPDATE;
    DELETE FROM user_generators ug WHERE ug.user_id = v_uid AND ug.slot_index = v_slot;

    INSERT INTO user_generators (user_id, generator_id, slot_index)
    VALUES (v_uid, v_gen.id, v_slot)
    RETURNING id INTO v_id;

    UPDATE profiles SET balance_ovk = balance_ovk - v_gen.price_ovk, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    PERFORM public.bump_counter(v_uid, 'buy_generator', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, 15) g;

    RETURN QUERY SELECT v_balance, v_id, v_slot, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.unlock_gen_slot()
RETURNS TABLE (new_balance NUMERIC, new_gen_slots INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_slots INTEGER;
    v_balance NUMERIC;
    v_cost NUMERIC;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT COALESCE(p.unlocked_gen_slots, 1), p.balance_ovk INTO v_slots, v_balance FROM profiles p WHERE p.id = v_uid;
    IF v_slots >= 4 THEN
        RAISE EXCEPTION 'Достигнут максимум слотов генераторов (4)';
    END IF;

    v_cost := ROUND(100 * POWER(2.5::NUMERIC, GREATEST(0, v_slots - 1)), 6);
    IF v_balance < v_cost THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_cost, 2);
    END IF;

    UPDATE profiles
    SET balance_ovk = balance_ovk - v_cost, unlocked_gen_slots = v_slots + 1, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    RETURN QUERY SELECT v_balance, v_slots + 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.unlock_room(p_room INTEGER)
RETURNS TABLE (new_balance NUMERIC) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_level INTEGER;
    v_balance NUMERIC;
    v_r2 BOOLEAN;
    v_r3 BOOLEAN;
    v_need INTEGER;
    v_cost NUMERIC;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF p_room NOT IN (2, 3) THEN
        RAISE EXCEPTION 'Неверный номер комнаты';
    END IF;

    SELECT COALESCE(p.player_level, 1), p.balance_ovk, p.room_2_unlocked, p.room_3_unlocked
    INTO v_level, v_balance, v_r2, v_r3
    FROM profiles p WHERE p.id = v_uid;

    v_need := CASE p_room WHEN 2 THEN 50 ELSE 100 END;
    v_cost := CASE p_room WHEN 2 THEN 50000 ELSE 500000 END;

    IF v_level < v_need THEN
        RAISE EXCEPTION 'Нужен уровень %', v_need;
    END IF;
    IF (p_room = 2 AND v_r2) OR (p_room = 3 AND v_r3) THEN
        RAISE EXCEPTION 'Комната % уже разблокирована', p_room;
    END IF;
    IF v_balance < v_cost THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', v_cost;
    END IF;

    UPDATE profiles
    SET balance_ovk = balance_ovk - v_cost,
        room_2_unlocked = room_2_unlocked OR p_room = 2,
        room_3_unlocked = room_3_unlocked OR p_room = 3,
        current_room = p_room,
        updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    RETURN QUERY SELECT v_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DO $$
BEGIN
    IF (
        SELECT COUNT(*) FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name IN ('rack_count', 'rack_layout')
    ) = 2 THEN
        EXECUTE $f$
            CREATE OR REPLACE FUNCTION public.buy_rack(p_rack_item_id INTEGER)
            RETURNS TABLE (new_balance NUMERIC, new_racks INTEGER, new_slots INTEGER, new_layout JSONB) AS $b$
            DECLARE
                v_uid UUID := auth.uid();
                v_owned INTEGER;
                v_balance NUMERIC;
                v_layout JSONB;
                v_cost NUMERIC;
                v_cap INTEGER := 6;
                v_entry JSONB;
                v_slots INTEGER := 0;
                i INTEGER;
            BEGIN
                PERFORM public.lock_active_profile(v_uid);

                SELECT LEAST(4, GREATEST(1, COALESCE(p.rack_count, 1))), p.balance_ovk,
                       CASE WHEN jsonb_typeof(p.rack_layout) = 'array' THEN p.rack_layout ELSE '[]'::jsonb END
                INTO v_owned, v_balance, v_layout
                FROM profiles p WHERE p.id = v_uid;

                IF v_owned >= 4 THEN
                    RAISE EXCEPTION 'Достигнут максимум стеллажей (4)';
                END IF;

                IF p_rack_item_id IS NULL THEN
                    v_cost := (ARRAY[0, 200, 2500, 30000])[v_owned + 1];
                    v_entry := jsonb_build_object('id', NULL, 'cap', 6);
                ELSE
                    SELECT r.price_ovk, LEAST(12, GREATEST(2, r.capacity)) INTO v_cost, v_cap
                    FROM rack_items r WHERE r.id = p_rack_item_id;
                    IF NOT FOUND THEN
                        RAISE EXCEPTION 'Стеллаж не найден в каталоге';
                    END IF;
                    v_entry := jsonb_build_object('id', p_rack_item_id, 'cap', v_cap);
                END IF;

                IF v_balance < v_cost THEN
                    RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_cost, 2);
                END IF;

                WHILE jsonb_array_length(v_layout) < v_owned LOOP
                    v_layout := v_layout || jsonb_build_array(jsonb_build_object('id', NULL, 'cap', 6));
                END LOOP;
                v_layout := (SELECT COALESCE(jsonb_agg(e ORDER BY n), '[]'::jsonb)
                             FROM jsonb_array_elements(v_layout) WITH ORDINALITY AS t(e, n)
                             WHERE n <= v_owned) || jsonb_build_array(v_entry);

                FOR i IN 0 .. jsonb_array_length(v_layout) - 1 LOOP
                    IF i = 0 THEN
                        v_slots := v_slots + 6;
                    ELSE
                        v_slots := v_slots + LEAST(12, GREATEST(2, COALESCE((v_layout -> i ->> 'cap')::INTEGER, 6)));
                    END IF;
                END LOOP;
                v_slots := LEAST(48, v_slots);

                UPDATE profiles
                SET balance_ovk = balance_ovk - v_cost,
                    rack_count = v_owned + 1,
                    rack_layout = v_layout,
                    office_slots = v_slots,
                    updated_at = NOW()
                WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

                RETURN QUERY SELECT v_balance, v_owned + 1, v_slots, v_layout;
            END;
            $b$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
        $f$;
        EXECUTE 'REVOKE ALL ON FUNCTION public.buy_rack(INTEGER) FROM PUBLIC, anon';
        EXECUTE 'GRANT EXECUTE ON FUNCTION public.buy_rack(INTEGER) TO authenticated';
    END IF;
END $$;

DO $$
BEGIN
    IF to_regprocedure('public.record_earnings(numeric, boolean)') IS NOT NULL THEN
        EXECUTE 'REVOKE ALL ON FUNCTION public.record_earnings(NUMERIC, BOOLEAN) FROM PUBLIC, anon, authenticated';
    END IF;
END $$;

REVOKE ALL ON FUNCTION public.player_rate(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.office_buffer(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.settle_buffer(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.calculate_offline_earnings(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sync_player_state(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_office_state() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_buffer() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.activate_boost() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.buy_miner(INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.buy_generator(INTEGER, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unlock_gen_slot() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unlock_room(INTEGER) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.calculate_offline_earnings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_player_state(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_office_state() TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_buffer() TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_boost() TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_miner(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_generator(INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_gen_slot() TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_room(INTEGER) TO authenticated;

NOTIFY pgrst, 'reload schema';
