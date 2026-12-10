CREATE OR REPLACE FUNCTION public.unlock_room_v2(p_room INTEGER, p_method TEXT)
RETURNS JSONB AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_level INTEGER;
    v_balance NUMERIC;
    v_gems INTEGER;
    v_r2 BOOLEAN;
    v_r3 BOOLEAN;
    v_need INTEGER;
    v_ovk NUMERIC;
    v_gem_cost INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF p_room NOT IN (2, 3) THEN
        RAISE EXCEPTION 'Неверный номер комнаты';
    END IF;
    IF p_method NOT IN ('level', 'ovk', 'gems') THEN
        RAISE EXCEPTION 'Неверный способ разблокировки';
    END IF;

    SELECT COALESCE(p.player_level, 1), p.balance_ovk, COALESCE(p.gems, 0), COALESCE(p.room_2_unlocked, false), COALESCE(p.room_3_unlocked, false)
    INTO v_level, v_balance, v_gems, v_r2, v_r3
    FROM profiles p WHERE p.id = v_uid;

    IF (p_room = 2 AND v_r2) OR (p_room = 3 AND v_r3) THEN
        RAISE EXCEPTION 'Комната % уже открыта', p_room;
    END IF;
    IF p_room = 3 AND NOT v_r2 THEN
        RAISE EXCEPTION 'Сначала откройте комнату 2';
    END IF;

    v_need := CASE p_room WHEN 2 THEN 50 ELSE 100 END;
    v_ovk := CASE p_room WHEN 2 THEN 250000 ELSE 2500000 END;
    v_gem_cost := CASE p_room WHEN 2 THEN 300 ELSE 1200 END;

    IF p_method = 'level' THEN
        IF v_level < v_need THEN
            RAISE EXCEPTION 'Нужен уровень %', v_need;
        END IF;
    ELSIF p_method = 'ovk' THEN
        IF v_balance < v_ovk THEN
            RAISE EXCEPTION 'Недостаточно OVK. Нужно: %', v_ovk;
        END IF;
        UPDATE profiles SET balance_ovk = balance_ovk - v_ovk WHERE id = v_uid;
    ELSE
        IF v_gems < v_gem_cost THEN
            RAISE EXCEPTION 'Недостаточно Gems. Нужно: %', v_gem_cost;
        END IF;
        UPDATE profiles SET gems = gems - v_gem_cost WHERE id = v_uid;
    END IF;

    UPDATE profiles
    SET room_2_unlocked = COALESCE(room_2_unlocked, false) OR p_room = 2,
        room_3_unlocked = COALESCE(room_3_unlocked, false) OR p_room = 3,
        current_room = p_room,
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk, gems INTO v_balance, v_gems;

    RETURN jsonb_build_object('new_balance', v_balance, 'new_gems', v_gems, 'room', p_room);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.merge_parts_cost(p_target_miner INTEGER)
RETURNS INTEGER AS $$
    SELECT (10 * GREATEST(1, CEIL(COALESCE(p_target_miner, 1) / 10.0)))::INTEGER;
$$ LANGUAGE sql IMMUTABLE;

DROP FUNCTION IF EXISTS public.merge_into_miner(UUID, UUID[]);

CREATE FUNCTION public.merge_into_miner(p_main_id UUID, p_donor_ids UUID[])
RETURNS TABLE (main_id UUID, new_miner_id INTEGER, slot_index INTEGER, new_exp BIGINT, new_level INTEGER, new_parts BIGINT, parts_spent INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_miner_id INTEGER;
    v_slot INTEGER;
    v_target INTEGER;
    v_count INTEGER;
    v_exp BIGINT;
    v_level INTEGER;
    v_cost INTEGER;
    v_parts BIGINT;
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
    IF v_target > 100 OR NOT EXISTS (SELECT 1 FROM miners m WHERE m.id = v_target) THEN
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

    v_cost := public.merge_parts_cost(v_target);
    SELECT COALESCE(p.parts, 0) INTO v_parts FROM profiles p WHERE p.id = v_uid;
    IF v_parts < v_cost THEN
        RAISE EXCEPTION 'Недостаточно деталей: нужно %, есть %', v_cost, v_parts;
    END IF;

    DELETE FROM user_miners um
    WHERE um.id = ANY(p_donor_ids) AND um.user_id = v_uid AND um.miner_id = v_miner_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count <> 2 THEN
        RAISE EXCEPTION 'Не удалось списать доноров';
    END IF;

    UPDATE profiles SET parts = parts - v_cost WHERE id = v_uid RETURNING parts INTO v_parts;

    UPDATE user_miners um
    SET miner_id = v_target, upgrade_level = 0
    WHERE um.id = p_main_id AND um.user_id = v_uid;

    PERFORM public.bump_counter(v_uid, 'merge', 1);
    SELECT g.new_exp, g.new_level INTO v_exp, v_level FROM public.grant_exp(v_uid, 40) g;

    RETURN QUERY SELECT p_main_id, v_target, v_slot, v_exp, v_level, v_parts, v_cost;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TABLE IF NOT EXISTS public.market_listings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    seller_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    item_type TEXT NOT NULL CHECK (item_type IN ('miner', 'decor', 'parts')),
    miner_id INTEGER REFERENCES public.miners(id),
    upgrade_level INTEGER NOT NULL DEFAULT 0 CHECK (upgrade_level BETWEEN 0 AND 3),
    decor_key TEXT REFERENCES public.decor_items(key),
    parts_amount INTEGER NOT NULL DEFAULT 0 CHECK (parts_amount >= 0),
    price NUMERIC(30, 8) NOT NULL CHECK (price > 0),
    currency TEXT NOT NULL CHECK (currency IN ('ovk', 'gems')),
    fee NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (fee >= 0),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'sold', 'canceled')),
    buyer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS market_listings_active_idx ON public.market_listings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS market_listings_seller_idx ON public.market_listings (seller_id, created_at DESC);

ALTER TABLE public.market_listings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Market listings readable" ON public.market_listings;
CREATE POLICY "Market listings readable" ON public.market_listings
    FOR SELECT USING (status = 'active' OR seller_id = auth.uid() OR buyer_id = auth.uid());
REVOKE ALL ON public.market_listings FROM anon, authenticated;
GRANT SELECT ON public.market_listings TO authenticated;
GRANT ALL ON public.market_listings TO service_role;

CREATE OR REPLACE FUNCTION public.market_fee_percent()
RETURNS NUMERIC AS $$
    SELECT 5::NUMERIC;
$$ LANGUAGE sql IMMUTABLE;

CREATE OR REPLACE FUNCTION public.market_create_listing(p_type TEXT, p_item TEXT, p_amount INTEGER, p_price NUMERIC, p_currency TEXT)
RETURNS UUID AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_id UUID;
    v_miner INTEGER;
    v_level INTEGER;
    v_slot INTEGER;
    v_equipped BOOLEAN;
    v_parts BIGINT;
    v_price NUMERIC;
BEGIN
    PERFORM public.lock_active_profile(v_uid);

    IF p_type NOT IN ('miner', 'decor', 'parts') THEN
        RAISE EXCEPTION 'Этот предмет нельзя выставить на биржу';
    END IF;
    IF p_currency NOT IN ('ovk', 'gems') THEN
        RAISE EXCEPTION 'Неверная валюта';
    END IF;
    IF p_price IS NULL OR p_price <= 0 THEN
        RAISE EXCEPTION 'Укажите цену больше 0';
    END IF;
    IF p_currency = 'gems' THEN
        v_price := floor(p_price);
        IF v_price < 1 OR v_price > 1000000 THEN
            RAISE EXCEPTION 'Цена в Gems: от 1 до 1 000 000';
        END IF;
    ELSE
        v_price := round(p_price, 2);
        IF v_price < 0.01 OR v_price > 1000000000000 THEN
            RAISE EXCEPTION 'Цена в OVK вне допустимого диапазона';
        END IF;
    END IF;
    IF (SELECT COUNT(*) FROM market_listings WHERE seller_id = v_uid AND status = 'active') >= 20 THEN
        RAISE EXCEPTION 'Не больше 20 активных лотов';
    END IF;

    IF p_type = 'miner' THEN
        SELECT um.miner_id, COALESCE(um.upgrade_level, 0), um.slot_index INTO v_miner, v_level, v_slot
        FROM user_miners um WHERE um.id = p_item::UUID AND um.user_id = v_uid FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Майнер не найден';
        END IF;
        IF v_slot IS NOT NULL THEN
            RAISE EXCEPTION 'Сначала уберите майнер со стеллажа в инвентарь';
        END IF;
        DELETE FROM user_miners WHERE id = p_item::UUID AND user_id = v_uid;
        INSERT INTO market_listings (seller_id, item_type, miner_id, upgrade_level, price, currency)
        VALUES (v_uid, 'miner', v_miner, v_level, v_price, p_currency) RETURNING id INTO v_id;
    ELSIF p_type = 'decor' THEN
        SELECT ud.equipped INTO v_equipped FROM user_decor ud WHERE ud.user_id = v_uid AND ud.decor_key = p_item FOR UPDATE;
        IF NOT FOUND THEN
            RAISE EXCEPTION 'Декор не найден';
        END IF;
        IF v_equipped THEN
            RAISE EXCEPTION 'Сначала снимите декор';
        END IF;
        DELETE FROM user_decor WHERE user_id = v_uid AND decor_key = p_item;
        INSERT INTO market_listings (seller_id, item_type, decor_key, price, currency)
        VALUES (v_uid, 'decor', p_item, v_price, p_currency) RETURNING id INTO v_id;
    ELSE
        IF p_amount IS NULL OR p_amount < 1 OR p_amount > 1000000 THEN
            RAISE EXCEPTION 'Количество деталей: от 1 до 1 000 000';
        END IF;
        SELECT COALESCE(parts, 0) INTO v_parts FROM profiles WHERE id = v_uid;
        IF v_parts < p_amount THEN
            RAISE EXCEPTION 'Недостаточно деталей';
        END IF;
        UPDATE profiles SET parts = parts - p_amount WHERE id = v_uid;
        INSERT INTO market_listings (seller_id, item_type, parts_amount, price, currency)
        VALUES (v_uid, 'parts', p_amount, v_price, p_currency) RETURNING id INTO v_id;
    END IF;

    RETURN v_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.market_deliver(p_listing public.market_listings, p_user UUID)
RETURNS VOID AS $$
BEGIN
    IF p_listing.item_type = 'miner' THEN
        INSERT INTO user_miners (user_id, miner_id, slot_index, upgrade_level)
        VALUES (p_user, p_listing.miner_id, NULL, p_listing.upgrade_level);
    ELSIF p_listing.item_type = 'decor' THEN
        INSERT INTO user_decor (user_id, decor_key, equipped) VALUES (p_user, p_listing.decor_key, false)
        ON CONFLICT (user_id, decor_key) DO NOTHING;
    ELSE
        UPDATE profiles SET parts = COALESCE(parts, 0) + p_listing.parts_amount WHERE id = p_user;
    END IF;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.market_cancel_listing(p_id UUID)
RETURNS VOID AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_row public.market_listings%ROWTYPE;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT * INTO v_row FROM market_listings WHERE id = p_id FOR UPDATE;
    IF NOT FOUND OR v_row.seller_id <> v_uid THEN
        RAISE EXCEPTION 'Лот не найден';
    END IF;
    IF v_row.status <> 'active' THEN
        RAISE EXCEPTION 'Лот уже закрыт';
    END IF;
    PERFORM public.market_deliver(v_row, v_uid);
    UPDATE market_listings SET status = 'canceled', closed_at = NOW() WHERE id = p_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.market_buy_listing(p_id UUID)
RETURNS JSONB AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_row public.market_listings%ROWTYPE;
    v_fee NUMERIC;
    v_balance NUMERIC;
    v_gems INTEGER;
BEGIN
    PERFORM public.lock_active_profile(v_uid);
    SELECT * INTO v_row FROM market_listings WHERE id = p_id FOR UPDATE;
    IF NOT FOUND OR v_row.status <> 'active' THEN
        RAISE EXCEPTION 'Лот уже продан или снят';
    END IF;
    IF v_row.seller_id = v_uid THEN
        RAISE EXCEPTION 'Нельзя купить свой лот';
    END IF;
    IF v_row.item_type = 'decor' AND EXISTS (SELECT 1 FROM user_decor WHERE user_id = v_uid AND decor_key = v_row.decor_key) THEN
        RAISE EXCEPTION 'У вас уже есть этот декор';
    END IF;

    IF v_row.currency = 'ovk' THEN
        v_fee := round(v_row.price * public.market_fee_percent() / 100, 8);
        SELECT balance_ovk INTO v_balance FROM profiles WHERE id = v_uid;
        IF v_balance < v_row.price THEN
            RAISE EXCEPTION 'Недостаточно OVK';
        END IF;
        UPDATE profiles SET balance_ovk = balance_ovk - v_row.price WHERE id = v_uid;
        UPDATE profiles SET balance_ovk = balance_ovk + (v_row.price - v_fee) WHERE id = v_row.seller_id;
    ELSE
        v_fee := floor(v_row.price * public.market_fee_percent() / 100);
        SELECT COALESCE(gems, 0) INTO v_gems FROM profiles WHERE id = v_uid;
        IF v_gems < v_row.price THEN
            RAISE EXCEPTION 'Недостаточно Gems';
        END IF;
        UPDATE profiles SET gems = gems - v_row.price::INTEGER WHERE id = v_uid;
        UPDATE profiles SET gems = gems + (v_row.price - v_fee)::INTEGER WHERE id = v_row.seller_id;
    END IF;

    PERFORM public.market_deliver(v_row, v_uid);
    UPDATE market_listings SET status = 'sold', buyer_id = v_uid, fee = v_fee, closed_at = NOW() WHERE id = p_id;

    SELECT balance_ovk, COALESCE(gems, 0) INTO v_balance, v_gems FROM profiles WHERE id = v_uid;
    RETURN jsonb_build_object('new_balance', v_balance, 'new_gems', v_gems, 'item_type', v_row.item_type, 'fee', v_fee);
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.get_market_listings(p_type TEXT DEFAULT NULL, p_limit INTEGER DEFAULT 100)
RETURNS TABLE (
    id UUID,
    item_type TEXT,
    miner_id INTEGER,
    upgrade_level INTEGER,
    decor_key TEXT,
    parts_amount INTEGER,
    price NUMERIC,
    currency TEXT,
    status TEXT,
    created_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,
    seller_name TEXT,
    is_mine BOOLEAN,
    bought_by_me BOOLEAN
) AS $$
    SELECT l.id, l.item_type, l.miner_id, l.upgrade_level, l.decor_key, l.parts_amount, l.price, l.currency, l.status,
           l.created_at, l.closed_at,
           COALESCE(NULLIF(p.username, ''), 'Майнер-' || LEFT(p.id::TEXT, 4)),
           l.seller_id = auth.uid(),
           l.buyer_id = auth.uid()
    FROM market_listings l
    JOIN profiles p ON p.id = l.seller_id
    WHERE auth.uid() IS NOT NULL
      AND (p_type IS NULL OR l.item_type = p_type)
      AND (l.status = 'active' OR l.seller_id = auth.uid() OR l.buyer_id = auth.uid())
    ORDER BY (l.status = 'active') DESC, l.created_at DESC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 100), 1), 300);
$$ LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public;

CREATE TABLE IF NOT EXISTS public.leaderboard_awards (
    id BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    period_key TEXT NOT NULL CHECK (char_length(period_key) BETWEEN 3 AND 40),
    rank INTEGER NOT NULL CHECK (rank BETWEEN 1 AND 10),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    gems INTEGER NOT NULL DEFAULT 0 CHECK (gems >= 0),
    ovk NUMERIC(30, 8) NOT NULL DEFAULT 0 CHECK (ovk >= 0),
    awarded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (period_key, rank)
);

ALTER TABLE public.leaderboard_awards ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users view own leaderboard awards" ON public.leaderboard_awards;
CREATE POLICY "Users view own leaderboard awards" ON public.leaderboard_awards FOR SELECT USING (auth.uid() = user_id);
REVOKE ALL ON public.leaderboard_awards FROM anon, authenticated;
GRANT SELECT ON public.leaderboard_awards TO authenticated;
GRANT ALL ON public.leaderboard_awards TO service_role;

CREATE OR REPLACE FUNCTION public.award_leaderboard(p_period TEXT, p_gems INTEGER[], p_ovk NUMERIC[])
RETURNS INTEGER AS $$
DECLARE
    v_period TEXT := btrim(COALESCE(p_period, ''));
    v_count INTEGER := 0;
    v_gems INTEGER;
    v_ovk NUMERIC;
    r RECORD;
BEGIN
    IF char_length(v_period) < 3 OR char_length(v_period) > 40 THEN
        RAISE EXCEPTION 'Некорректный период';
    END IF;
    IF EXISTS (SELECT 1 FROM leaderboard_awards WHERE period_key = v_period) THEN
        RAISE EXCEPTION 'Призы за период % уже выданы', v_period;
    END IF;
    FOR r IN
        SELECT p.id, ROW_NUMBER() OVER (ORDER BY p.exp DESC, p.player_level DESC, p.created_at ASC) AS rnk
        FROM profiles p WHERE NOT COALESCE(p.is_banned, false)
        ORDER BY rnk LIMIT 10
    LOOP
        v_gems := GREATEST(0, COALESCE(p_gems[r.rnk], 0));
        v_ovk := GREATEST(0, COALESCE(p_ovk[r.rnk], 0));
        INSERT INTO leaderboard_awards (period_key, rank, user_id, gems, ovk) VALUES (v_period, r.rnk, r.id, v_gems, v_ovk);
        PERFORM public.grant_game_reward(r.id, 'gems', v_gems);
        PERFORM public.grant_game_reward(r.id, 'ovk', v_ovk);
        v_count := v_count + 1;
    END LOOP;
    RETURN v_count;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE OR REPLACE FUNCTION public.award_weekly_leaderboard_if_due()
RETURNS INTEGER AS $$
DECLARE
    v_period TEXT := 'week-' || to_char(date_trunc('week', NOW()) - INTERVAL '1 day', 'IYYY-IW');
BEGIN
    IF EXISTS (SELECT 1 FROM leaderboard_awards WHERE period_key = v_period) THEN
        RETURN 0;
    END IF;
    RETURN public.award_leaderboard(
        v_period,
        ARRAY[500, 300, 200, 100, 100, 50, 50, 50, 50, 50],
        ARRAY[0, 0, 0, 0, 0, 0, 0, 0, 0, 0]::NUMERIC[]
    );
EXCEPTION WHEN unique_violation THEN
    RETURN 0;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP FUNCTION IF EXISTS public.get_player_card(INTEGER);

CREATE FUNCTION public.get_player_card(p_rank INTEGER)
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
    is_me BOOLEAN,
    current_room INTEGER,
    power_watts INTEGER,
    vip_until TIMESTAMPTZ,
    awards INTEGER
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
           p.id = auth.uid(),
           COALESCE(p.current_room, 1),
           (SELECT COALESCE(SUM(m.power_watts), 0)::INTEGER FROM user_miners um JOIN miners m ON m.id = um.miner_id
             WHERE um.user_id = p.id AND um.slot_index IS NOT NULL),
           p.vip_until,
           (SELECT COUNT(*)::INTEGER FROM leaderboard_awards la WHERE la.user_id = p.id)
    FROM profiles p
    LEFT JOIN LATERAL (
        SELECT m.id, m.name, m.rarity FROM user_miners um JOIN miners m ON m.id = um.miner_id
        WHERE um.user_id = p.id ORDER BY m.ovk_per_minute DESC LIMIT 1
    ) b ON true
    WHERE p.id = v_target;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.unlock_room_v2(INTEGER, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.merge_into_miner(UUID, UUID[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.market_create_listing(TEXT, TEXT, INTEGER, NUMERIC, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.market_cancel_listing(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.market_buy_listing(UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_market_listings(TEXT, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.market_deliver(public.market_listings, UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.award_leaderboard(TEXT, INTEGER[], NUMERIC[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.award_weekly_leaderboard_if_due() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_player_card(INTEGER) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.unlock_room_v2(INTEGER, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.merge_into_miner(UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.market_create_listing(TEXT, TEXT, INTEGER, NUMERIC, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.market_cancel_listing(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.market_buy_listing(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_market_listings(TEXT, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_player_card(INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.award_leaderboard(TEXT, INTEGER[], NUMERIC[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.award_weekly_leaderboard_if_due() TO service_role;
