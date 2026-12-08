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

DO $$
BEGIN
    IF to_regclass('public.miner_buffers') IS NULL THEN
        UPDATE public.profiles p
        SET buffer_ovk = GREATEST(
                GREATEST(0, COALESCE(p.buffer_ovk, 0)),
                LEAST(
                    r.rate * 360,
                    GREATEST(0, COALESCE(p.buffer_ovk, 0))
                        + r.rate * GREATEST(0, EXTRACT(EPOCH FROM (NOW() - LEAST(COALESCE(p.buffer_at, NOW()), NOW()))) / 60)
                )
            ),
            buffer_at = NOW()
        FROM (SELECT pr.id, public.player_rate(pr.id) AS rate FROM public.profiles pr) r
        WHERE r.id = p.id;

        CREATE TABLE public.miner_buffers (
            user_miner_id UUID PRIMARY KEY,
            user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
            buffer_ovk NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (buffer_ovk >= 0),
            buffer_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            last_release_at TIMESTAMPTZ
        );
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS miner_buffers_user_idx ON public.miner_buffers (user_id);

INSERT INTO public.miner_buffers (user_miner_id, user_id)
SELECT um.id, um.user_id FROM public.user_miners um
ON CONFLICT (user_miner_id) DO NOTHING;

DELETE FROM public.miner_buffers mb
WHERE NOT EXISTS (SELECT 1 FROM public.user_miners um WHERE um.id = mb.user_miner_id);

ALTER TABLE public.miner_buffers ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can view own miner buffers" ON public.miner_buffers;
CREATE POLICY "Users can view own miner buffers"
    ON public.miner_buffers FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);
REVOKE ALL ON public.miner_buffers FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.miner_buffers FROM authenticated;
GRANT SELECT ON public.miner_buffers TO authenticated;
GRANT ALL ON public.miner_buffers TO service_role;

CREATE OR REPLACE FUNCTION public.miner_buffer_cap(p_income NUMERIC)
RETURNS NUMERIC AS $$
    SELECT GREATEST(0, COALESCE(p_income, 0)) * 500;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.miner_release_exp(p_tier INTEGER, p_level INTEGER)
RETURNS INTEGER AS $$
    SELECT ROUND(50 * (1 + (GREATEST(1, COALESCE(p_tier, 1)) - 1) * 0.5) * (1 + 0.25 * LEAST(3, GREATEST(0, COALESCE(p_level, 0)))))::INTEGER;
$$ LANGUAGE sql IMMUTABLE;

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
    v_mult := 1 + COALESCE(v_decor, 0) / 100;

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

CREATE OR REPLACE FUNCTION public.office_buffer(p_user UUID)
RETURNS TABLE (amount NUMERIC, rate NUMERIC, cap NUMERIC, accrued_from TIMESTAMPTZ) AS $$
DECLARE
    v_pool NUMERIC;
    v_at TIMESTAMPTZ;
    v_amount NUMERIC;
    v_rate NUMERIC;
    v_cap NUMERIC;
BEGIN
    SELECT GREATEST(0, COALESCE(p.buffer_ovk, 0)), LEAST(COALESCE(p.buffer_at, NOW()), NOW())
    INTO v_pool, v_at
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;

    SELECT COALESCE(SUM(s.amount), 0),
           COALESCE(SUM(s.rate), 0),
           COALESCE(SUM(CASE WHEN s.rate > 0 THEN s.cap ELSE s.amount END), 0)
    INTO v_amount, v_rate, v_cap
    FROM public.miner_buffer_state(p_user) s;

    RETURN QUERY SELECT v_pool + v_amount, v_rate, v_pool + v_cap, v_at;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.settle_buffer(p_user UUID)
RETURNS VOID AS $$
BEGIN
    PERFORM 1 FROM profiles WHERE id = p_user FOR UPDATE;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    INSERT INTO miner_buffers (user_miner_id, user_id, buffer_ovk, buffer_at)
    SELECT s.user_miner_id, p_user, s.amount, NOW()
    FROM public.miner_buffer_state(p_user) s
    ON CONFLICT (user_miner_id) DO UPDATE
    SET buffer_ovk = EXCLUDED.buffer_ovk,
        buffer_at = EXCLUDED.buffer_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.settle_buffer_on_change()
RETURNS TRIGGER AS $$
DECLARE
    v_user UUID;
    v_amount NUMERIC;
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

    IF TG_TABLE_NAME = 'user_miners' THEN
        IF TG_OP = 'INSERT' THEN
            INSERT INTO miner_buffers (user_miner_id, user_id, buffer_ovk, buffer_at)
            VALUES (NEW.id, NEW.user_id, 0, NOW())
            ON CONFLICT (user_miner_id) DO UPDATE SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NULL;
        ELSIF TG_OP = 'DELETE' THEN
            SELECT s.amount INTO v_amount FROM public.miner_buffer_state(v_user) s WHERE s.user_miner_id = OLD.id;
            IF COALESCE(v_amount, 0) > 0 THEN
                UPDATE profiles SET buffer_ovk = GREATEST(0, COALESCE(buffer_ovk, 0)) + v_amount WHERE id = v_user;
            END IF;
            DELETE FROM miner_buffers WHERE user_miner_id = OLD.id;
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

DROP FUNCTION IF EXISTS public.claim_buffer();
CREATE OR REPLACE FUNCTION public.claim_buffer()
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC, exp_gained INTEGER, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_pool NUMERIC;
    v_miners NUMERIC := 0;
    v_amount NUMERIC;
    v_gain INTEGER := 0;
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT GREATEST(0, COALESCE(p.buffer_ovk, 0)), p.exp, p.player_level INTO v_pool, v_exp, v_level
    FROM profiles p WHERE p.id = v_uid;

    SELECT COALESCE(SUM(FLOOR(s.amount * 100000000) / 100000000), 0),
           COALESCE(SUM(CASE WHEN s.cap > 0 THEN FLOOR(s.exp_full * LEAST(1, s.amount / s.cap)) ELSE 0 END), 0)
    INTO v_miners, v_gain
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

DROP FUNCTION IF EXISTS public.release_miner(UUID);
CREATE OR REPLACE FUNCTION public.release_miner(p_user_miner_id UUID)
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC, exp_gained INTEGER, new_exp BIGINT, new_level INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_amount NUMERIC;
    v_cap NUMERIC;
    v_exp_full INTEGER;
    v_gain INTEGER := 0;
    v_balance NUMERIC;
    v_exp BIGINT;
    v_level INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF NOT EXISTS (SELECT 1 FROM user_miners um WHERE um.id = p_user_miner_id AND um.user_id = v_uid) THEN
        RAISE EXCEPTION 'Майнер не найден';
    END IF;

    SELECT s.amount, s.cap, s.exp_full INTO v_amount, v_cap, v_exp_full
    FROM public.miner_buffer_state(v_uid) s
    WHERE s.user_miner_id = p_user_miner_id;

    v_amount := FLOOR(COALESCE(v_amount, 0) * 100000000) / 100000000;
    IF v_amount <= 0 THEN
        RAISE EXCEPTION 'Буфер майнера пуст — освобождать нечего';
    END IF;

    IF v_cap > 0 THEN
        v_gain := FLOOR(v_exp_full * LEAST(1, v_amount / v_cap))::INTEGER;
    END IF;

    INSERT INTO miner_buffers (user_miner_id, user_id, buffer_ovk, buffer_at, last_release_at)
    VALUES (p_user_miner_id, v_uid, 0, NOW(), NOW())
    ON CONFLICT (user_miner_id) DO UPDATE
    SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NOW();

    UPDATE profiles
    SET balance_ovk = balance_ovk + v_amount,
        last_sync_at = NOW(),
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk, exp, player_level INTO v_balance, v_exp, v_level;

    PERFORM public.bump_counter(v_uid, 'earned', v_amount);
    IF v_gain > 0 THEN
        PERFORM public.bump_counter(v_uid, 'claim', 1);
        SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, v_gain) g;
    END IF;

    RETURN QUERY SELECT v_amount, v_balance, v_gain, v_exp, v_level;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_miner_buffers()
RETURNS TABLE (
    user_miner_id UUID,
    powered BOOLEAN,
    rate NUMERIC,
    cap NUMERIC,
    amount NUMERIC,
    exp_full INTEGER,
    last_release_at TIMESTAMPTZ,
    server_now TIMESTAMPTZ
) AS $$
DECLARE
    v_uid UUID := auth.uid();
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;
    RETURN QUERY
    SELECT s.user_miner_id, s.powered, s.rate, s.cap, s.amount, s.exp_full, s.last_release_at, NOW()
    FROM public.miner_buffer_state(v_uid) s;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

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
REVOKE ALL ON FUNCTION public.miner_buffer_state(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_miner(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_miner_buffers() FROM PUBLIC, anon;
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
GRANT EXECUTE ON FUNCTION public.release_miner(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_miner_buffers() TO authenticated;
GRANT EXECUTE ON FUNCTION public.activate_boost() TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_miner(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_generator(INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_gen_slot() TO authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_room(INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_progress(p_user UUID, p_level INTEGER, p_exp BIGINT)
RETURNS TABLE (new_level INTEGER, new_exp BIGINT) AS $$
BEGIN
    IF p_level IS NULL OR p_level < 1 OR p_level > 1000 THEN
        RAISE EXCEPTION 'Уровень должен быть от 1 до 1000';
    END IF;
    IF p_exp IS NULL OR p_exp < 0 THEN
        RAISE EXCEPTION 'EXP не может быть отрицательным';
    END IF;
    UPDATE profiles
    SET player_level = p_level,
        exp = p_exp,
        updated_at = NOW()
    WHERE id = p_user;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    RETURN QUERY SELECT p_level, p_exp;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.admin_reset_buffers(p_user UUID, p_credit BOOLEAN)
RETURNS TABLE (amount NUMERIC, new_balance NUMERIC) AS $$
DECLARE
    v_pool NUMERIC;
    v_miners NUMERIC;
    v_amount NUMERIC;
    v_balance NUMERIC;
BEGIN
    SELECT GREATEST(0, COALESCE(p.buffer_ovk, 0)) INTO v_pool FROM profiles p WHERE p.id = p_user FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    SELECT COALESCE(SUM(s.amount), 0) INTO v_miners FROM public.miner_buffer_state(p_user) s;
    v_amount := FLOOR((v_pool + v_miners) * 100000000) / 100000000;

    UPDATE miner_buffers SET buffer_ovk = 0, buffer_at = NOW(), last_release_at = NOW() WHERE user_id = p_user;
    UPDATE profiles
    SET balance_ovk = balance_ovk + CASE WHEN p_credit THEN v_amount ELSE 0 END,
        buffer_ovk = 0,
        buffer_at = NOW(),
        updated_at = NOW()
    WHERE id = p_user
    RETURNING balance_ovk INTO v_balance;

    RETURN QUERY SELECT v_amount, v_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.admin_grant_miner(p_user UUID, p_miner_id INTEGER, p_count INTEGER)
RETURNS INTEGER AS $$
BEGIN
    IF p_count IS NULL OR p_count < 1 OR p_count > 20 THEN
        RAISE EXCEPTION 'Количество должно быть от 1 до 20';
    END IF;
    PERFORM 1 FROM profiles WHERE id = p_user FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM miners WHERE id = p_miner_id) THEN
        RAISE EXCEPTION 'Майнер не найден в каталоге';
    END IF;
    INSERT INTO user_miners (user_id, miner_id, slot_index)
    SELECT p_user, p_miner_id, NULL FROM generate_series(1, p_count);
    RETURN p_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.admin_set_progress(UUID, INTEGER, BIGINT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_reset_buffers(UUID, BOOLEAN) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_grant_miner(UUID, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_progress(UUID, INTEGER, BIGINT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_reset_buffers(UUID, BOOLEAN) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_grant_miner(UUID, INTEGER, INTEGER) TO service_role;

NOTIFY pgrst, 'reload schema';
