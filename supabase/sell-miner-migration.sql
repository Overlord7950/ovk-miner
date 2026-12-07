CREATE OR REPLACE FUNCTION public.sell_user_miner(p_user_miner_id UUID)
RETURNS TABLE (sold_amount DECIMAL, new_balance DECIMAL, miner_name TEXT, freed_slot INTEGER) AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_banned BOOLEAN;
    v_miner_id INTEGER;
    v_slot INTEGER;
    v_price DECIMAL;
    v_name TEXT;
    v_amount DECIMAL;
    v_balance DECIMAL;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Необходимо войти в аккаунт';
    END IF;

    SELECT COALESCE(p.is_banned, false)
    INTO v_banned
    FROM public.profiles p
    WHERE p.id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Профиль не найден';
    END IF;

    IF v_banned THEN
        RAISE EXCEPTION 'Аккаунт заблокирован';
    END IF;

    SELECT um.miner_id, um.slot_index
    INTO v_miner_id, v_slot
    FROM public.user_miners um
    WHERE um.id = p_user_miner_id AND um.user_id = v_uid
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Майнер не найден или уже продан';
    END IF;

    SELECT m.price_ovk, m.name
    INTO v_price, v_name
    FROM public.miners m
    WHERE m.id = v_miner_id;

    IF v_price IS NULL THEN
        RAISE EXCEPTION 'Майнер отсутствует в каталоге';
    END IF;

    v_amount := ROUND(v_price * 0.5, 6);

    DELETE FROM public.user_miners
    WHERE id = p_user_miner_id AND user_id = v_uid;

    UPDATE public.profiles
    SET balance_ovk = balance_ovk + v_amount,
        updated_at = NOW()
    WHERE id = v_uid
    RETURNING balance_ovk INTO v_balance;

    RETURN QUERY SELECT v_amount, v_balance, v_name, v_slot;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.sell_user_miner(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sell_user_miner(UUID) FROM anon;
GRANT EXECUTE ON FUNCTION public.sell_user_miner(UUID) TO authenticated;
