ALTER TABLE public.miners ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.generators ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

DO $$
BEGIN
    IF to_regclass('public.decor_items') IS NOT NULL THEN
        ALTER TABLE public.decor_items ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
    END IF;
    IF to_regclass('public.rack_items') IS NOT NULL THEN
        ALTER TABLE public.rack_items ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.block_inactive_catalog()
RETURNS TRIGGER AS $$
DECLARE
    v_active BOOLEAN;
BEGIN
    IF TG_TABLE_NAME = 'user_generators' THEN
        IF TG_OP = 'UPDATE' AND NEW.generator_id IS NOT DISTINCT FROM OLD.generator_id THEN
            RETURN NEW;
        END IF;
        SELECT COALESCE((to_jsonb(g) ->> 'is_active')::BOOLEAN, true) INTO v_active
        FROM generators g WHERE g.id = NEW.generator_id;
    ELSIF TG_TABLE_NAME = 'user_decor' THEN
        IF TG_OP = 'UPDATE' AND NEW.decor_key IS NOT DISTINCT FROM OLD.decor_key THEN
            RETURN NEW;
        END IF;
        SELECT COALESCE((to_jsonb(d) ->> 'is_active')::BOOLEAN, true) INTO v_active
        FROM decor_items d WHERE d.key = NEW.decor_key;
    END IF;
    IF v_active IS FALSE THEN
        RAISE EXCEPTION 'Эта позиция снята с продажи';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS block_inactive_generators ON public.user_generators;
CREATE TRIGGER block_inactive_generators
    BEFORE INSERT OR UPDATE ON public.user_generators
    FOR EACH ROW EXECUTE FUNCTION public.block_inactive_catalog();

DO $$
BEGIN
    IF to_regclass('public.user_decor') IS NOT NULL THEN
        DROP TRIGGER IF EXISTS block_inactive_decor ON public.user_decor;
        CREATE TRIGGER block_inactive_decor
            BEFORE INSERT OR UPDATE ON public.user_decor
            FOR EACH ROW EXECUTE FUNCTION public.block_inactive_catalog();
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.rack_layout_ids(p_layout JSONB)
RETURNS TABLE (rack_id INTEGER) AS $$
    SELECT (e ->> 'id')::INTEGER
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_layout) = 'array' THEN p_layout ELSE '[]'::jsonb END) e
    WHERE (e ->> 'id') ~ '^[0-9]{1,9}$';
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.block_inactive_rack()
RETURNS TRIGGER AS $$
DECLARE
    v_bad INTEGER;
BEGIN
    IF NEW.rack_layout IS NOT DISTINCT FROM OLD.rack_layout THEN
        RETURN NEW;
    END IF;
    SELECT n.rack_id INTO v_bad
    FROM (SELECT rack_id, COUNT(*) AS c FROM public.rack_layout_ids(NEW.rack_layout) GROUP BY rack_id) n
    LEFT JOIN (SELECT rack_id, COUNT(*) AS c FROM public.rack_layout_ids(OLD.rack_layout) GROUP BY rack_id) o
        ON o.rack_id = n.rack_id
    JOIN rack_items r ON r.id = n.rack_id
    WHERE n.c > COALESCE(o.c, 0)
      AND COALESCE((to_jsonb(r) ->> 'is_active')::BOOLEAN, true) = false
    LIMIT 1;
    IF v_bad IS NOT NULL THEN
        RAISE EXCEPTION 'Этот стеллаж снят с продажи';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DO $$
BEGIN
    IF to_regclass('public.rack_items') IS NOT NULL AND EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'rack_layout'
    ) THEN
        DROP TRIGGER IF EXISTS block_inactive_rack ON public.profiles;
        CREATE TRIGGER block_inactive_rack
            BEFORE UPDATE OF rack_layout ON public.profiles
            FOR EACH ROW EXECUTE FUNCTION public.block_inactive_rack();
    END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_catalog_usage(p_kind TEXT, p_id TEXT)
RETURNS TABLE (players INTEGER, items INTEGER, placed INTEGER) AS $$
BEGIN
    IF p_kind = 'miners' THEN
        IF p_id !~ '^[0-9]{1,9}$' THEN RAISE EXCEPTION 'Некорректный ID'; END IF;
        RETURN QUERY
        SELECT COUNT(DISTINCT um.user_id)::INTEGER, COUNT(*)::INTEGER, COUNT(*) FILTER (WHERE um.slot_index IS NOT NULL)::INTEGER
        FROM user_miners um WHERE um.miner_id = p_id::INTEGER;
    ELSIF p_kind = 'generators' THEN
        IF p_id !~ '^[0-9]{1,9}$' THEN RAISE EXCEPTION 'Некорректный ID'; END IF;
        RETURN QUERY
        SELECT COUNT(DISTINCT ug.user_id)::INTEGER, COUNT(*)::INTEGER, COUNT(*) FILTER (WHERE ug.slot_index IS NOT NULL)::INTEGER
        FROM user_generators ug WHERE ug.generator_id = p_id::INTEGER;
    ELSIF p_kind = 'decor' THEN
        IF to_regclass('public.user_decor') IS NULL THEN
            RETURN QUERY SELECT 0, 0, 0;
            RETURN;
        END IF;
        RETURN QUERY
        SELECT COUNT(DISTINCT ud.user_id)::INTEGER, COUNT(*)::INTEGER, COUNT(*) FILTER (WHERE ud.equipped)::INTEGER
        FROM user_decor ud WHERE ud.decor_key = p_id;
    ELSIF p_kind = 'racks' THEN
        IF p_id !~ '^[0-9]{1,9}$' THEN RAISE EXCEPTION 'Некорректный ID'; END IF;
        RETURN QUERY
        SELECT COUNT(DISTINCT p.id)::INTEGER, COUNT(*)::INTEGER, COUNT(*)::INTEGER
        FROM profiles p
        CROSS JOIN LATERAL public.rack_layout_ids(to_jsonb(p) -> 'rack_layout') r
        WHERE r.rack_id = p_id::INTEGER;
    ELSE
        RAISE EXCEPTION 'Неизвестный каталог';
    END IF;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.admin_delete_catalog_item(p_kind TEXT, p_id TEXT, p_force BOOLEAN)
RETURNS TABLE (affected_players INTEGER, removed_items INTEGER, refunded NUMERIC) AS $$
DECLARE
    v_id INTEGER;
    v_price NUMERIC := 0;
    v_starter BOOLEAN := false;
    v_players INTEGER := 0;
    v_items INTEGER := 0;
    v_placed INTEGER := 0;
    v_refund NUMERIC := 0;
    rec RECORD;
BEGIN
    IF p_kind NOT IN ('miners', 'generators', 'decor', 'racks') THEN
        RAISE EXCEPTION 'Неизвестный каталог';
    END IF;
    IF p_kind <> 'decor' THEN
        IF p_id IS NULL OR p_id !~ '^[0-9]{1,9}$' THEN
            RAISE EXCEPTION 'Некорректный ID';
        END IF;
        v_id := p_id::INTEGER;
    ELSIF p_id IS NULL OR p_id !~ '^[A-Za-z0-9_-]{1,64}$' THEN
        RAISE EXCEPTION 'Некорректный ключ';
    END IF;

    IF p_kind = 'miners' THEN
        SELECT GREATEST(0, m.price_ovk) INTO v_price FROM miners m WHERE m.id = v_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Запись не найдена'; END IF;
        IF v_id <= 100 THEN
            RAISE EXCEPTION 'Базовые майнеры №1–100 нельзя удалить — их можно только снять с продажи';
        END IF;
    ELSIF p_kind = 'generators' THEN
        SELECT GREATEST(0, g.price_ovk), COALESCE((to_jsonb(g) ->> 'is_starter')::BOOLEAN, false)
        INTO v_price, v_starter FROM generators g WHERE g.id = v_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Запись не найдена'; END IF;
        IF v_starter THEN
            RAISE EXCEPTION 'Стартовый генератор нельзя удалить';
        END IF;
    ELSIF p_kind = 'decor' THEN
        SELECT GREATEST(0, d.price_ovk) INTO v_price FROM decor_items d WHERE d.key = p_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Запись не найдена'; END IF;
    ELSE
        SELECT GREATEST(0, r.price_ovk) INTO v_price FROM rack_items r WHERE r.id = v_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Запись не найдена'; END IF;
    END IF;

    SELECT u.players, u.items, u.placed INTO v_players, v_items, v_placed FROM public.admin_catalog_usage(p_kind, p_id) u;

    IF v_items > 0 AND NOT COALESCE(p_force, false) THEN
        RAISE EXCEPTION 'Позиция используется: игроков %, шт. % — снимите её с продажи или удалите с компенсацией', v_players, v_items;
    END IF;

    IF v_items > 0 THEN
        IF p_kind = 'miners' THEN
            FOR rec IN SELECT um.user_id, COUNT(*)::INTEGER AS c FROM user_miners um WHERE um.miner_id = v_id GROUP BY um.user_id LOOP
                PERFORM 1 FROM profiles WHERE id = rec.user_id FOR UPDATE;
                DELETE FROM user_miners WHERE user_id = rec.user_id AND miner_id = v_id;
                UPDATE profiles SET balance_ovk = balance_ovk + v_price * rec.c, updated_at = NOW() WHERE id = rec.user_id;
                v_refund := v_refund + v_price * rec.c;
            END LOOP;
        ELSIF p_kind = 'generators' THEN
            FOR rec IN SELECT ug.user_id, COUNT(*)::INTEGER AS c FROM user_generators ug WHERE ug.generator_id = v_id GROUP BY ug.user_id LOOP
                PERFORM 1 FROM profiles WHERE id = rec.user_id FOR UPDATE;
                DELETE FROM user_generators WHERE user_id = rec.user_id AND generator_id = v_id;
                UPDATE profiles SET balance_ovk = balance_ovk + v_price * rec.c, updated_at = NOW() WHERE id = rec.user_id;
                v_refund := v_refund + v_price * rec.c;
            END LOOP;
        ELSIF p_kind = 'decor' THEN
            FOR rec IN SELECT ud.user_id, COUNT(*)::INTEGER AS c FROM user_decor ud WHERE ud.decor_key = p_id GROUP BY ud.user_id LOOP
                PERFORM 1 FROM profiles WHERE id = rec.user_id FOR UPDATE;
                DELETE FROM user_decor WHERE user_id = rec.user_id AND decor_key = p_id;
                UPDATE profiles SET balance_ovk = balance_ovk + v_price * rec.c, updated_at = NOW() WHERE id = rec.user_id;
                v_refund := v_refund + v_price * rec.c;
            END LOOP;
        ELSE
            UPDATE profiles p
            SET rack_layout = (
                    SELECT COALESCE(jsonb_agg(
                        CASE WHEN (e ->> 'id') = v_id::TEXT THEN jsonb_set(e, '{id}', 'null'::jsonb) ELSE e END
                        ORDER BY n), '[]'::jsonb)
                    FROM jsonb_array_elements(p.rack_layout) WITH ORDINALITY AS t(e, n)
                ),
                updated_at = NOW()
            WHERE jsonb_typeof(p.rack_layout) = 'array'
              AND EXISTS (SELECT 1 FROM public.rack_layout_ids(p.rack_layout) r WHERE r.rack_id = v_id);
        END IF;
    END IF;

    IF p_kind = 'miners' THEN
        DELETE FROM miners WHERE id = v_id;
    ELSIF p_kind = 'generators' THEN
        DELETE FROM generators WHERE id = v_id;
    ELSIF p_kind = 'decor' THEN
        DELETE FROM decor_items WHERE key = p_id;
    ELSE
        DELETE FROM rack_items WHERE id = v_id;
    END IF;

    PERFORM public.log_security_event(NULL, 'admin_catalog_delete', jsonb_build_object(
        'kind', p_kind, 'id', p_id, 'players', v_players, 'items', v_items, 'refunded', v_refund
    ));

    RETURN QUERY SELECT v_players, v_items, v_refund;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.block_inactive_catalog() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.block_inactive_rack() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_catalog_usage(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_delete_catalog_item(TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_catalog_usage(TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_catalog_item(TEXT, TEXT, BOOLEAN) TO service_role;

NOTIFY pgrst, 'reload schema';
