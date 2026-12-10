ALTER TABLE public.promo_codes ADD COLUMN IF NOT EXISTS title TEXT NOT NULL DEFAULT '';
ALTER TABLE public.promo_codes ADD COLUMN IF NOT EXISTS season_pass BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.promo_codes ADD COLUMN IF NOT EXISTS package_id INTEGER REFERENCES public.donate_packages(id) ON DELETE SET NULL;

ALTER TABLE public.promo_activations ADD COLUMN IF NOT EXISTS granted JSONB NOT NULL DEFAULT '{}'::jsonb;
CREATE INDEX IF NOT EXISTS promo_activations_time_idx ON public.promo_activations (activated_at DESC);

UPDATE public.payment_providers SET is_enabled = false WHERE is_enabled;

CREATE OR REPLACE FUNCTION public.redeem_promo(p_code TEXT)
RETURNS JSONB AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_code TEXT := upper(btrim(COALESCE(p_code, '')));
    v_promo public.promo_codes%ROWTYPE;
    v_pkg public.donate_packages%ROWTYPE;
    v_has_pkg BOOLEAN := false;
    v_add_gems INTEGER;
    v_add_vip INTEGER;
    v_pass BOOLEAN;
    v_season INTEGER;
    v_gems INTEGER;
    v_balance NUMERIC;
    v_vip TIMESTAMPTZ;
    v_granted JSONB;
BEGIN
    PERFORM public.lock_donate_profile(v_uid);
    IF char_length(v_code) < 3 OR char_length(v_code) > 32 THEN
        RAISE EXCEPTION 'Некорректный промокод';
    END IF;
    SELECT * INTO v_promo FROM public.promo_codes WHERE code = v_code FOR UPDATE;
    IF NOT FOUND OR NOT v_promo.is_active THEN
        RAISE EXCEPTION 'Промокод не найден';
    END IF;
    IF v_promo.expires_at IS NOT NULL AND v_promo.expires_at <= NOW() THEN
        RAISE EXCEPTION 'Срок действия промокода истёк';
    END IF;
    IF v_promo.max_activations IS NOT NULL AND v_promo.activations >= v_promo.max_activations THEN
        RAISE EXCEPTION 'Лимит активаций промокода исчерпан';
    END IF;
    IF EXISTS (SELECT 1 FROM public.promo_activations WHERE code = v_code AND user_id = v_uid) THEN
        RAISE EXCEPTION 'Вы уже активировали этот промокод';
    END IF;

    IF v_promo.package_id IS NOT NULL THEN
        SELECT * INTO v_pkg FROM public.donate_packages WHERE id = v_promo.package_id;
        v_has_pkg := FOUND;
    END IF;

    v_add_gems := v_promo.gems + CASE WHEN v_has_pkg THEN v_pkg.gems_amount + v_pkg.bonus_gems ELSE 0 END;
    v_add_vip := v_promo.vip_days + CASE WHEN v_has_pkg THEN v_pkg.vip_days ELSE 0 END;
    v_pass := v_promo.season_pass OR (v_has_pkg AND (v_pkg.type = 'season_pass' OR v_pkg.includes_pass));

    IF v_pass THEN
        v_season := public.active_season_id();
        IF v_season IS NULL THEN
            RAISE EXCEPTION 'Сейчас нет активного сезона — промокод на VIP-пропуск можно активировать позже';
        END IF;
    END IF;

    v_granted := jsonb_build_object(
        'gems', v_add_gems,
        'ovk', v_promo.ovk,
        'vip_days', v_add_vip,
        'season_pass', v_pass,
        'season_id', v_season,
        'package_title', CASE WHEN v_has_pkg THEN v_pkg.title ELSE NULL END
    );

    INSERT INTO public.promo_activations (code, user_id, granted) VALUES (v_code, v_uid, v_granted);
    UPDATE public.promo_codes SET activations = activations + 1 WHERE code = v_code;

    IF v_add_gems > 0 THEN
        PERFORM public.grant_game_reward(v_uid, 'gems', v_add_gems);
    END IF;
    IF v_promo.ovk > 0 THEN
        PERFORM public.grant_game_reward(v_uid, 'ovk', v_promo.ovk);
    END IF;
    IF v_add_vip > 0 THEN
        PERFORM public.extend_vip(v_uid, v_add_vip);
    END IF;
    IF v_pass THEN
        INSERT INTO public.user_season_progress (user_id, season_id, has_vip_pass)
        VALUES (v_uid, v_season, true)
        ON CONFLICT (user_id, season_id) DO UPDATE SET has_vip_pass = true, updated_at = NOW();
    END IF;

    SELECT gems, balance_ovk, vip_until INTO v_gems, v_balance, v_vip FROM public.profiles WHERE id = v_uid;
    RETURN v_granted || jsonb_build_object(
        'title', v_promo.title,
        'new_gems', v_gems,
        'new_balance', v_balance,
        'vip_until', v_vip
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

REVOKE ALL ON FUNCTION public.redeem_promo(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.redeem_promo(TEXT) TO authenticated;
