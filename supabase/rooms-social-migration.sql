CREATE TABLE IF NOT EXISTS public.game_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.game_settings ADD COLUMN IF NOT EXISTS music_preset TEXT NOT NULL DEFAULT 'chiptune1';
ALTER TABLE public.game_settings ADD COLUMN IF NOT EXISTS custom_audio_url TEXT NOT NULL DEFAULT '';
ALTER TABLE public.game_settings ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
ALTER TABLE public.game_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

DO $$
DECLARE
    v_has_key BOOLEAN;
    v_has_value BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'game_settings' AND column_name = 'key'
    ) INTO v_has_key;
    SELECT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'game_settings' AND column_name = 'value'
    ) INTO v_has_value;

    IF v_has_key AND v_has_value THEN
        BEGIN
            EXECUTE $q$
                INSERT INTO public.game_settings (key, value)
                VALUES ('music_config', '{"preset":"chiptune1","customUrl":""}')
                ON CONFLICT (key) DO NOTHING
            $q$;
        EXCEPTION WHEN others THEN
            IF NOT EXISTS (SELECT 1 FROM public.game_settings) THEN
                RAISE NOTICE 'game_settings: music_config row not seeded (%)', SQLERRM;
            END IF;
        END;
    ELSIF NOT EXISTS (SELECT 1 FROM public.game_settings) THEN
        BEGIN
            EXECUTE 'INSERT INTO public.game_settings DEFAULT VALUES';
        EXCEPTION WHEN others THEN
            RAISE NOTICE 'game_settings: default row not inserted (%)', SQLERRM;
        END;
    END IF;
END $$;

GRANT ALL ON public.game_settings TO service_role;
GRANT SELECT ON public.game_settings TO authenticated, anon;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rack_count_2 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rack_layout_2 JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rack_count_3 INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS rack_layout_3 JSONB NOT NULL DEFAULT '[]'::jsonb;

CREATE OR REPLACE FUNCTION public.protect_profile_room_racks()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF TG_OP = 'INSERT' THEN
            NEW.rack_count_2 := 0;
            NEW.rack_layout_2 := '[]'::jsonb;
            NEW.rack_count_3 := 0;
            NEW.rack_layout_3 := '[]'::jsonb;
        ELSE
            NEW.rack_count_2 := OLD.rack_count_2;
            NEW.rack_layout_2 := OLD.rack_layout_2;
            NEW.rack_count_3 := OLD.rack_count_3;
            NEW.rack_layout_3 := OLD.rack_layout_3;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS protect_profile_room_racks ON public.profiles;
CREATE TRIGGER protect_profile_room_racks
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.protect_profile_room_racks();

CREATE OR REPLACE FUNCTION public.rack_ranges(p_user UUID)
RETURNS TABLE (rack_index INTEGER, slot_start INTEGER, slot_cap INTEGER) AS $$
DECLARE
    v_count INTEGER;
    v_layout JSONB;
    v_start INTEGER;
    v_cap INTEGER;
    v_raw NUMERIC;
    v_room INTEGER;
    v_c2 INTEGER;
    v_l2 JSONB;
    v_c3 INTEGER;
    v_l3 JSONB;
    v_c1 INTEGER;
    v_l1 JSONB;
    i INTEGER;
BEGIN
    SELECT LEAST(4, GREATEST(1, COALESCE(p.rack_count, 1))), COALESCE(p.rack_layout, '[]'::jsonb),
           LEAST(4, GREATEST(0, COALESCE(p.rack_count_2, 0))), COALESCE(p.rack_layout_2, '[]'::jsonb),
           LEAST(4, GREATEST(0, COALESCE(p.rack_count_3, 0))), COALESCE(p.rack_layout_3, '[]'::jsonb)
    INTO v_c1, v_l1, v_c2, v_l2, v_c3, v_l3
    FROM profiles p WHERE p.id = p_user;
    IF NOT FOUND THEN
        RETURN;
    END IF;
    FOR v_room IN 1..3 LOOP
        v_count := CASE v_room WHEN 1 THEN v_c1 WHEN 2 THEN v_c2 ELSE v_c3 END;
        v_layout := CASE v_room WHEN 1 THEN v_l1 WHEN 2 THEN v_l2 ELSE v_l3 END;
        v_start := (v_room - 1) * 48;
        IF v_count > 0 THEN
            FOR i IN 0..(v_count - 1) LOOP
                v_cap := 6;
                IF (v_room > 1 OR i > 0) AND jsonb_typeof(v_layout) = 'array' THEN
                    BEGIN
                        v_raw := (v_layout -> i ->> 'cap')::NUMERIC;
                    EXCEPTION WHEN others THEN
                        v_raw := NULL;
                    END;
                    IF v_raw IS NOT NULL AND v_raw > 0 THEN
                        v_cap := LEAST(12, GREATEST(2, FLOOR(v_raw)::INTEGER));
                    END IF;
                END IF;
                v_cap := LEAST(v_cap, (v_room * 48) - v_start);
                EXIT WHEN v_cap <= 0;
                rack_index := (v_room - 1) * 4 + i;
                slot_start := v_start;
                slot_cap := v_cap;
                RETURN NEXT;
                v_start := v_start + v_cap;
            END LOOP;
        END IF;
    END LOOP;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.slot_active_for(p_user UUID, p_slot INTEGER)
RETURNS BOOLEAN AS $$
BEGIN
    IF p_slot IS NULL OR p_slot < 0 OR p_slot >= 144 THEN
        RETURN FALSE;
    END IF;
    RETURN EXISTS (
        SELECT 1 FROM public.rack_ranges(p_user) r
        WHERE p_slot >= r.slot_start AND p_slot < r.slot_start + r.slot_cap
    );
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
    WHERE um.user_id = p_user AND um.slot_index IS NOT NULL AND public.slot_active_for(p_user, um.slot_index);

    v_load := CASE
        WHEN v_used <= 0 THEN 0
        WHEN v_avail <= 0 THEN 1.5
        ELSE LEAST(1.5, v_used / v_avail)
    END;
    v_dust := LEAST(20, GREATEST(0, EXTRACT(EPOCH FROM (NOW() - v_serviced)) / 3600) * 0.5);
    v_capacity := GREATEST(1, (SELECT COALESCE(SUM(rr.slot_cap), 0)::INTEGER FROM public.rack_ranges(p_user) rr));
    v_temp := GREATEST(18, 28 + 35 * v_load + 12 * (v_placed::NUMERIC / GREATEST(1, v_capacity)) + v_dust - 6 * v_cooling);

    temp := ROUND(v_temp, 1);
    heat_mult := CASE WHEN v_temp >= 95 THEN 0.7 WHEN v_temp >= 80 THEN 0.85 ELSE 1 END;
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
          AND public.slot_active_for(p_user, um.slot_index)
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
        IF rec.slot IS NOT NULL AND public.slot_active_for(p_user, rec.slot) THEN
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
        FROM generate_series(0, 143) gs
        WHERE public.slot_active_for(v_uid, gs)
          AND NOT EXISTS (SELECT 1 FROM user_miners x WHERE x.user_id = v_uid AND x.slot_index = gs)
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

CREATE OR REPLACE FUNCTION public.guard_client_owned_rows()
RETURNS TRIGGER AS $$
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
        IF TG_OP = 'UPDATE' AND NEW.slot_index IS NOT NULL AND NEW.slot_index IS DISTINCT FROM OLD.slot_index THEN
            IF NOT public.slot_active_for(NEW.user_id, NEW.slot_index) THEN
                RAISE EXCEPTION 'Слот вне стеллажей этой комнаты';
            END IF;
            IF NEW.slot_index >= 48 AND NOT EXISTS (
                SELECT 1 FROM profiles p WHERE p.id = NEW.user_id
                  AND ((NEW.slot_index < 96 AND COALESCE(p.room_2_unlocked, false))
                    OR (NEW.slot_index >= 96 AND COALESCE(p.room_3_unlocked, false)))
            ) THEN
                RAISE EXCEPTION 'Комната закрыта';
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

CREATE OR REPLACE FUNCTION public.buy_room_rack(p_rack_item_id INTEGER, p_room INTEGER)
RETURNS TABLE (new_balance NUMERIC, new_racks INTEGER, new_slots INTEGER, new_layout JSONB) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_owned INTEGER;
    v_balance NUMERIC;
    v_layout JSONB;
    v_cost NUMERIC;
    v_cap INTEGER := 6;
    v_entry JSONB;
    v_open BOOLEAN;
    v_slots INTEGER := 0;
    i INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF p_room NOT IN (2, 3) THEN
        RAISE EXCEPTION 'Неверный номер комнаты';
    END IF;

    SELECT CASE p_room WHEN 2 THEN COALESCE(p.room_2_unlocked, false) ELSE COALESCE(p.room_3_unlocked, false) END,
           LEAST(4, GREATEST(0, COALESCE(CASE p_room WHEN 2 THEN p.rack_count_2 ELSE p.rack_count_3 END, 0))),
           p.balance_ovk,
           CASE WHEN jsonb_typeof(CASE p_room WHEN 2 THEN p.rack_layout_2 ELSE p.rack_layout_3 END) = 'array'
                THEN CASE p_room WHEN 2 THEN p.rack_layout_2 ELSE p.rack_layout_3 END ELSE '[]'::jsonb END
    INTO v_open, v_owned, v_balance, v_layout
    FROM profiles p WHERE p.id = v_uid;

    IF NOT v_open THEN
        RAISE EXCEPTION 'Сначала откройте комнату %', p_room;
    END IF;
    IF v_owned >= 4 THEN
        RAISE EXCEPTION 'В комнате уже 4 стеллажа';
    END IF;

    IF p_rack_item_id IS NULL THEN
        v_cost := CASE p_room
            WHEN 2 THEN (ARRAY[5000, 20000, 80000, 250000])[v_owned + 1]
            ELSE (ARRAY[50000, 200000, 800000, 2500000])[v_owned + 1]
        END;
        v_entry := jsonb_build_object('id', NULL, 'cap', 6);
    ELSE
        SELECT r.price_ovk, LEAST(12, GREATEST(2, r.capacity)) INTO v_cost, v_cap
        FROM rack_items r WHERE r.id = p_rack_item_id AND COALESCE((to_jsonb(r) ->> 'is_active')::BOOLEAN, true);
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
        v_slots := v_slots + LEAST(12, GREATEST(2, COALESCE((v_layout -> i ->> 'cap')::INTEGER, 6)));
    END LOOP;
    v_slots := LEAST(48, v_slots);

    IF p_room = 2 THEN
        UPDATE profiles SET balance_ovk = balance_ovk - v_cost, rack_count_2 = v_owned + 1, rack_layout_2 = v_layout, updated_at = NOW()
        WHERE id = v_uid RETURNING balance_ovk INTO v_balance;
    ELSE
        UPDATE profiles SET balance_ovk = balance_ovk - v_cost, rack_count_3 = v_owned + 1, rack_layout_3 = v_layout, updated_at = NOW()
        WHERE id = v_uid RETURNING balance_ovk INTO v_balance;
    END IF;

    RETURN QUERY SELECT v_balance, v_owned + 1, v_slots, v_layout;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

ALTER TABLE public.decor_items DROP CONSTRAINT IF EXISTS decor_items_kind_check;
ALTER TABLE public.decor_items ADD CONSTRAINT decor_items_kind_check CHECK (kind IN ('poster', 'rug', 'neon', 'wall', 'floor', 'desk'));

INSERT INTO public.decor_items (key, name, kind, price_ovk, bonus_percent, description, sort_order) VALUES
('desk_mug',     'Кружка «OVK»',     'desk', 15,    0.5, 'Горячий кофе для ночного майнинга', 60),
('desk_cactus',  'Кактус-биткоин',   'desk', 300,   1.0, 'Колючий талисман на удачу',         61),
('desk_lamp',    'Неоновая лампа',   'desk', 2500,  1.5, 'Светится в такт хешрейту',          62),
('desk_trophy',  'Золотой кубок',    'desk', 20000, 2.0, 'Награда лучшему майнеру',           63)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.user_decor ADD COLUMN IF NOT EXISTS room_index INTEGER;
ALTER TABLE public.user_decor DROP CONSTRAINT IF EXISTS user_decor_room_index_check;
ALTER TABLE public.user_decor ADD CONSTRAINT user_decor_room_index_check CHECK (room_index IS NULL OR room_index BETWEEN 1 AND 3);
UPDATE public.user_decor SET room_index = 1 WHERE equipped AND room_index IS NULL;
UPDATE public.user_decor SET room_index = NULL WHERE NOT equipped AND room_index IS NOT NULL;

CREATE OR REPLACE FUNCTION public.room_open_for(p_user UUID, p_room INTEGER)
RETURNS BOOLEAN AS $$
    SELECT CASE p_room
        WHEN 1 THEN true
        WHEN 2 THEN COALESCE((SELECT p.room_2_unlocked FROM profiles p WHERE p.id = p_user), false)
        WHEN 3 THEN COALESCE((SELECT p.room_3_unlocked FROM profiles p WHERE p.id = p_user), false)
        ELSE false
    END;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_decor_in_room(p_key TEXT, p_equipped BOOLEAN, p_room INTEGER)
RETURNS VOID AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_kind TEXT;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT di.kind INTO v_kind
    FROM user_decor ud JOIN decor_items di ON di.key = ud.decor_key
    WHERE ud.user_id = v_uid AND ud.decor_key = p_key
    FOR UPDATE OF ud;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Предмет не куплен';
    END IF;

    IF p_equipped THEN
        IF p_room IS NULL OR NOT public.room_open_for(v_uid, p_room) THEN
            RAISE EXCEPTION 'Комната закрыта';
        END IF;
        UPDATE user_decor ud SET equipped = FALSE, room_index = NULL
        FROM decor_items di
        WHERE ud.decor_key = di.key AND ud.user_id = v_uid AND di.kind = v_kind
          AND COALESCE(ud.room_index, 1) = p_room AND ud.equipped AND ud.decor_key <> p_key;
        UPDATE user_decor SET equipped = TRUE, room_index = p_room WHERE user_id = v_uid AND decor_key = p_key;
    ELSE
        UPDATE user_decor SET equipped = FALSE, room_index = NULL WHERE user_id = v_uid AND decor_key = p_key;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.set_decor_equipped(p_key TEXT, p_equipped BOOLEAN)
RETURNS VOID AS $$
BEGIN
    PERFORM public.set_decor_in_room(
        p_key,
        p_equipped,
        COALESCE((SELECT p.current_room FROM profiles p WHERE p.id = auth.uid()), 1)
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.buy_decor(p_key TEXT)
RETURNS DECIMAL AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_item RECORD;
    v_balance DECIMAL;
    v_room INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT * INTO v_item FROM decor_items d WHERE d.key = p_key AND COALESCE((to_jsonb(d) ->> 'is_active')::BOOLEAN, true);
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Предмет не найден';
    END IF;

    SELECT balance_ovk, LEAST(3, GREATEST(1, COALESCE(current_room, 1))) INTO v_balance, v_room FROM profiles WHERE id = v_uid;
    IF NOT public.room_open_for(v_uid, v_room) THEN
        v_room := 1;
    END IF;

    IF EXISTS (SELECT 1 FROM user_decor WHERE user_id = v_uid AND decor_key = p_key) THEN
        RAISE EXCEPTION 'Предмет уже куплен';
    END IF;
    IF v_balance < v_item.price_ovk THEN
        RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', ROUND(v_item.price_ovk, 2);
    END IF;

    UPDATE profiles SET balance_ovk = balance_ovk - v_item.price_ovk, updated_at = NOW()
    WHERE id = v_uid RETURNING balance_ovk INTO v_balance;

    UPDATE user_decor ud SET equipped = FALSE, room_index = NULL
    FROM decor_items di
    WHERE ud.decor_key = di.key AND ud.user_id = v_uid AND di.kind = v_item.kind
      AND ud.equipped AND COALESCE(ud.room_index, 1) = v_room;

    INSERT INTO user_decor (user_id, decor_key, equipped, room_index)
    VALUES (v_uid, p_key, TRUE, v_room);

    RETURN v_balance;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.protect_user_decor_room()
RETURNS TRIGGER AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') THEN
        IF TG_OP = 'INSERT' THEN
            RAISE EXCEPTION 'Декор покупается только через магазин';
        END IF;
        NEW.room_index := OLD.room_index;
        NEW.equipped := OLD.equipped;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

DROP TRIGGER IF EXISTS protect_user_decor_room ON public.user_decor;
CREATE TRIGGER protect_user_decor_room
    BEFORE INSERT OR UPDATE ON public.user_decor
    FOR EACH ROW EXECUTE FUNCTION public.protect_user_decor_room();

CREATE TABLE IF NOT EXISTS public.social_missions (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 80),
    description TEXT NOT NULL DEFAULT '',
    platform TEXT NOT NULL DEFAULT 'telegram' CHECK (platform IN ('telegram', 'youtube', 'x', 'discord', 'tiktok', 'other')),
    url TEXT NOT NULL CHECK (url ~* '^https?://'),
    reward_ovk NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (reward_ovk >= 0),
    reward_gems INTEGER NOT NULL DEFAULT 0 CHECK (reward_gems >= 0),
    reward_pass_exp INTEGER NOT NULL DEFAULT 0 CHECK (reward_pass_exp >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_social_missions (
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    mission_id BIGINT NOT NULL REFERENCES public.social_missions(id) ON DELETE CASCADE,
    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    claimed_at TIMESTAMPTZ,
    granted JSONB,
    PRIMARY KEY (user_id, mission_id)
);

ALTER TABLE public.social_missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_social_missions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Active social missions readable" ON public.social_missions;
CREATE POLICY "Active social missions readable" ON public.social_missions FOR SELECT TO authenticated USING (is_active);
DROP POLICY IF EXISTS "Own social progress readable" ON public.user_social_missions;
CREATE POLICY "Own social progress readable" ON public.user_social_missions FOR SELECT TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON public.social_missions FROM anon, authenticated;
REVOKE ALL ON public.user_social_missions FROM anon, authenticated;
GRANT SELECT ON public.social_missions TO authenticated;
GRANT SELECT ON public.user_social_missions TO authenticated;
GRANT ALL ON public.social_missions TO service_role;
GRANT ALL ON public.user_social_missions TO service_role;

CREATE OR REPLACE FUNCTION public.get_social_missions()
RETURNS TABLE (
    id BIGINT,
    title TEXT,
    description TEXT,
    platform TEXT,
    url TEXT,
    reward_ovk NUMERIC,
    reward_gems INTEGER,
    reward_pass_exp INTEGER,
    opened_at TIMESTAMPTZ,
    claimed_at TIMESTAMPTZ
) AS $$
    SELECT m.id, m.title, m.description, m.platform, m.url, m.reward_ovk, m.reward_gems, m.reward_pass_exp,
           u.opened_at, u.claimed_at
    FROM social_missions m
    LEFT JOIN user_social_missions u ON u.mission_id = m.id AND u.user_id = auth.uid()
    WHERE auth.uid() IS NOT NULL AND (m.is_active OR u.claimed_at IS NOT NULL)
    ORDER BY (u.claimed_at IS NOT NULL), m.sort_order, m.id;
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.open_social_mission(p_id BIGINT)
RETURNS TIMESTAMPTZ AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_at TIMESTAMPTZ;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    IF NOT EXISTS (SELECT 1 FROM social_missions WHERE id = p_id AND is_active) THEN
        RAISE EXCEPTION 'Задание не найдено';
    END IF;
    INSERT INTO user_social_missions (user_id, mission_id, opened_at)
    VALUES (v_uid, p_id, NOW())
    ON CONFLICT (user_id, mission_id) DO NOTHING;
    SELECT opened_at INTO v_at FROM user_social_missions WHERE user_id = v_uid AND mission_id = p_id;
    RETURN v_at;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.claim_social_mission(p_id BIGINT)
RETURNS JSONB AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_m public.social_missions%ROWTYPE;
    v_opened TIMESTAMPTZ;
    v_claimed TIMESTAMPTZ;
    v_pass INTEGER := 0;
    v_grant JSONB;
    v_balance NUMERIC;
    v_gems INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    SELECT * INTO v_m FROM social_missions WHERE id = p_id AND is_active;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Задание не найдено';
    END IF;

    SELECT opened_at, claimed_at INTO v_opened, v_claimed
    FROM user_social_missions WHERE user_id = v_uid AND mission_id = p_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Сначала откройте ссылку задания';
    END IF;
    IF v_claimed IS NOT NULL THEN
        RAISE EXCEPTION 'Награда уже получена';
    END IF;
    IF v_opened > NOW() - INTERVAL '5 seconds' THEN
        RAISE EXCEPTION 'Выполните задание и вернитесь через пару секунд';
    END IF;

    PERFORM public.grant_game_reward(v_uid, 'ovk', v_m.reward_ovk);
    PERFORM public.grant_game_reward(v_uid, 'gems', v_m.reward_gems);
    IF v_m.reward_pass_exp > 0 THEN
        BEGIN
            v_pass := COALESCE(public.add_season_points(v_uid, v_m.reward_pass_exp), 0);
            IF v_pass > 0 THEN
                v_pass := v_m.reward_pass_exp;
            END IF;
        EXCEPTION WHEN undefined_function OR undefined_table THEN
            v_pass := 0;
        END;
    END IF;

    v_grant := jsonb_build_object('ovk', v_m.reward_ovk, 'gems', v_m.reward_gems, 'pass_exp', v_pass);
    UPDATE user_social_missions SET claimed_at = NOW(), granted = v_grant WHERE user_id = v_uid AND mission_id = p_id;

    SELECT balance_ovk, COALESCE(gems, 0) INTO v_balance, v_gems FROM profiles WHERE id = v_uid;
    RETURN v_grant || jsonb_build_object('new_balance', v_balance, 'new_gems', v_gems);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.rack_ranges(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.slot_active_for(UUID, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.room_open_for(UUID, INTEGER) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.buy_room_rack(INTEGER, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_decor_in_room(TEXT, BOOLEAN, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_decor_equipped(TEXT, BOOLEAN) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.buy_decor(TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_social_missions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.open_social_mission(BIGINT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_social_mission(BIGINT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.auto_fill_slots() FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.buy_room_rack(INTEGER, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_decor_in_room(TEXT, BOOLEAN, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_decor_equipped(TEXT, BOOLEAN) TO authenticated;
GRANT EXECUTE ON FUNCTION public.buy_decor(TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_social_missions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.open_social_mission(BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_social_mission(BIGINT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.auto_fill_slots() TO authenticated;
GRANT EXECUTE ON FUNCTION public.rack_ranges(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.slot_active_for(UUID, INTEGER) TO authenticated, service_role;
