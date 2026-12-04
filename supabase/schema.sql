CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

GRANT USAGE ON SCHEMA public TO authenticated;
GRANT USAGE ON SCHEMA public TO anon;
GRANT USAGE ON SCHEMA public TO service_role;

CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    username TEXT,
    balance_ovk DECIMAL(20, 6) NOT NULL DEFAULT 1.0,
    last_sync_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    office_slots INTEGER NOT NULL DEFAULT 6,
    max_power_watts INTEGER NOT NULL DEFAULT 500,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT ALL ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.profiles;
CREATE POLICY "Users can view own profile"
    ON public.profiles FOR SELECT
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.profiles;
CREATE POLICY "Users can insert own profile"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
CREATE POLICY "Users can update own profile"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id);

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO public.profiles (id, username)
    VALUES (NEW.id, NEW.raw_user_meta_data->>'username');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE TABLE IF NOT EXISTS public.miners (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    tier INTEGER NOT NULL CHECK (tier >= 1 AND tier <= 10),
    price_ovk DECIMAL(20, 6) NOT NULL,
    ovk_per_minute DECIMAL(20, 8) NOT NULL,
    power_watts INTEGER NOT NULL,
    image_url TEXT,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT ON public.miners TO authenticated;
GRANT SELECT ON public.miners TO anon;
GRANT ALL ON public.miners TO service_role;

ALTER TABLE public.miners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can view miners catalog" ON public.miners;
CREATE POLICY "Anyone can view miners catalog"
    ON public.miners FOR SELECT
    TO authenticated, anon
    USING (true);

CREATE TABLE IF NOT EXISTS public.user_miners (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    miner_id INTEGER NOT NULL REFERENCES public.miners(id),
    slot_index INTEGER,
    purchased_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT unique_user_slot UNIQUE (user_id, slot_index),
    CONSTRAINT valid_slot_index CHECK (slot_index IS NULL OR slot_index >= 0)
);

GRANT ALL ON public.user_miners TO authenticated;
GRANT ALL ON public.user_miners TO service_role;

CREATE INDEX IF NOT EXISTS idx_user_miners_user_id ON public.user_miners(user_id);

ALTER TABLE public.user_miners ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own miners" ON public.user_miners;
CREATE POLICY "Users can view own miners"
    ON public.user_miners FOR SELECT
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can insert own miners" ON public.user_miners;
CREATE POLICY "Users can insert own miners"
    ON public.user_miners FOR INSERT
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update own miners" ON public.user_miners;
CREATE POLICY "Users can update own miners"
    ON public.user_miners FOR UPDATE
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can delete own miners" ON public.user_miners;
CREATE POLICY "Users can delete own miners"
    ON public.user_miners FOR DELETE
    USING (auth.uid() = user_id);

INSERT INTO public.miners (id, name, tier, price_ovk, ovk_per_minute, power_watts, description) VALUES
(1, 'USB Stick v1', 1, 1.00, 0.01000000, 10, 'Простейший майнер на USB-флешке'),
(2, 'USB Stick v2', 1, 1.15, 0.01120000, 15, 'Улучшенная версия USB-майнера'),
(3, 'Mini Rig', 1, 1.32, 0.01254400, 20, 'Компактная мини-ферма'),
(4, 'Desktop Miner', 1, 1.52, 0.01404928, 25, 'Настольный майнер для начинающих'),
(5, 'Laptop Farm', 1, 1.75, 0.01573520, 30, 'Ферма из старых ноутбуков'),
(6, 'Pi Cluster', 1, 2.01, 0.01762342, 35, 'Кластер Raspberry Pi'),
(7, 'Old Server', 1, 2.31, 0.01973824, 40, 'Переделанный офисный сервер'),
(8, 'Gaming PC', 1, 2.66, 0.02210683, 45, 'Игровой ПК на подработке'),
(9, 'Dual GPU Rig', 1, 3.06, 0.02475965, 50, 'Система с двумя видеокартами'),
(10, 'Triple GPU Rig', 1, 3.52, 0.02773081, 55, 'Три GPU работают на вас'),
(11, 'Quad GPU Rig', 2, 4.05, 0.03105851, 80, 'Четыре видеокарты в одном корпусе'),
(12, 'Penta GPU Rig', 2, 4.65, 0.03478553, 85, 'Пять GPU — серьезный подход'),
(13, 'Hexa GPU Rig', 2, 5.35, 0.03895979, 90, 'Шесть карт, нужно охлаждение'),
(14, 'Open Air Frame', 2, 6.15, 0.04363497, 95, 'Открытая рама для 6+ GPU'),
(15, 'Mining Rack v1', 2, 7.08, 0.04887117, 100, 'Первая серверная стойка'),
(16, 'Mining Rack v2', 2, 8.14, 0.05473571, 105, 'Улучшенная стойка с охлаждением'),
(17, 'Home Datacenter', 2, 9.36, 0.06130399, 110, 'Мини-датацентр в гараже'),
(18, 'Pro Rig Alpha', 2, 10.76, 0.06866047, 115, 'Профессиональная ферма Alpha'),
(19, 'Pro Rig Beta', 2, 12.38, 0.07689973, 120, 'Профессиональная ферма Beta'),
(20, 'Pro Rig Gamma', 2, 14.23, 0.08612769, 125, 'Профессиональная ферма Gamma'),
(21, 'ASIC Starter', 3, 16.37, 0.09646302, 170, 'Первый ASIC-майнер'),
(22, 'ASIC Basic', 3, 18.82, 0.10803858, 175, 'Базовый ASIC для профи'),
(23, 'ASIC Standard', 3, 21.65, 0.12100321, 180, 'Стандартный ASIC'),
(24, 'ASIC Enhanced', 3, 24.89, 0.13552360, 185, 'Улучшенный ASIC'),
(25, 'ASIC Pro', 3, 28.63, 0.15178643, 190, 'Профессиональный ASIC'),
(26, 'ASIC Elite', 3, 32.92, 0.17000080, 195, 'Элитный ASIC'),
(27, 'ASIC Master', 3, 37.86, 0.19040090, 200, 'Мастер-класс ASIC'),
(28, 'ASIC Expert', 3, 43.54, 0.21324901, 205, 'Экспертный ASIC'),
(29, 'ASIC Champion', 3, 50.07, 0.23883889, 210, 'Чемпионский ASIC'),
(30, 'ASIC Legend', 3, 57.58, 0.26749956, 215, 'Легендарный ASIC'),
(31, 'Rack Server S1', 4, 66.21, 0.29959950, 280, 'Серверная стойка S1'),
(32, 'Rack Server S2', 4, 76.14, 0.33555144, 285, 'Серверная стойка S2'),
(33, 'Rack Server S3', 4, 87.57, 0.37581762, 290, 'Серверная стойка S3'),
(34, 'Rack Server S4', 4, 100.70, 0.42091573, 295, 'Серверная стойка S4'),
(35, 'Rack Server S5', 4, 115.81, 0.47142562, 300, 'Серверная стойка S5'),
(36, 'Container Rig', 4, 133.18, 0.52799669, 305, 'Контейнерная ферма'),
(37, 'Container Farm', 4, 153.16, 0.59135630, 310, 'Контейнерный комплекс'),
(38, 'Mini Datacenter', 4, 176.13, 0.66231905, 315, 'Мини-датацентр'),
(39, 'Datacenter Pod', 4, 202.55, 0.74179734, 320, 'Датацентр-Pod'),
(40, 'Datacenter Module', 4, 232.94, 0.83081302, 325, 'Датацентр-модуль'),
(41, 'Industrial Rig v1', 5, 267.88, 0.93051058, 410, 'Промышленный риг v1'),
(42, 'Industrial Rig v2', 5, 308.06, 1.04217185, 415, 'Промышленный риг v2'),
(43, 'Industrial Rig v3', 5, 354.27, 1.16723247, 420, 'Промышленный риг v3'),
(44, 'Factory Floor v1', 5, 407.41, 1.30730037, 425, 'Заводской цех v1'),
(45, 'Factory Floor v2', 5, 468.53, 1.46417641, 430, 'Заводской цех v2'),
(46, 'Factory Floor v3', 5, 538.81, 1.63987758, 435, 'Заводской цех v3'),
(47, 'Warehouse Rig', 5, 619.63, 1.83666289, 440, 'Складской комплекс'),
(48, 'Warehouse Farm', 5, 712.57, 2.05706244, 445, 'Складская ферма'),
(49, 'Warehouse Complex', 5, 819.46, 2.30390993, 450, 'Складской мега-комплекс'),
(50, 'Regional Hub', 5, 942.38, 2.58037912, 455, 'Региональный хаб'),
(51, 'Enterprise Node', 6, 1083.74, 2.89002462, 560, 'Корпоративный узел'),
(52, 'Enterprise Cluster', 6, 1246.30, 3.23682757, 565, 'Корпоративный кластер'),
(53, 'Enterprise Grid', 6, 1433.24, 3.62524688, 570, 'Корпоративная сеть'),
(54, 'Campus Farm v1', 6, 1648.23, 4.06027651, 575, 'Кампус-ферма v1'),
(55, 'Campus Farm v2', 6, 1895.46, 4.54750969, 580, 'Кампус-ферма v2'),
(56, 'Campus Datacenter', 6, 2179.78, 5.09321085, 585, 'Кампус-датацентр'),
(57, 'City Node', 6, 2506.75, 5.70439616, 590, 'Городской узел'),
(58, 'City Hub', 6, 2882.77, 6.38892370, 595, 'Городской хаб'),
(59, 'Metro Complex', 6, 3315.18, 7.15559454, 600, 'Метро-комплекс'),
(60, 'Metro Datacenter', 6, 3812.46, 8.01426589, 605, 'Метро-датацентр'),
(61, 'National Node v1', 7, 4384.33, 8.97597780, 730, 'Национальный узел v1'),
(62, 'National Node v2', 7, 5041.98, 10.05309513, 735, 'Национальный узел v2'),
(63, 'National Grid', 7, 5798.28, 11.25946655, 740, 'Национальная сеть'),
(64, 'National Farm', 7, 6668.02, 12.61060254, 745, 'Национальная ферма'),
(65, 'National Complex', 7, 7668.22, 14.12387485, 750, 'Национальный комплекс'),
(66, 'National Hub', 7, 8818.46, 15.81873983, 755, 'Национальный хаб'),
(67, 'National Datacenter', 7, 10141.23, 17.72498861, 760, 'Нац. датацентр'),
(68, 'Federal Node', 7, 11662.41, 19.85198724, 765, 'Федеральный узел'),
(69, 'Federal Hub', 7, 13411.78, 22.23422571, 770, 'Федеральный хаб'),
(70, 'Federal Datacenter', 7, 15423.54, 24.90233280, 775, 'Федеральный датацентр'),
(71, 'Continental Node', 8, 17737.07, 27.89061274, 920, 'Континентальный узел'),
(72, 'Continental Grid', 8, 20397.63, 31.23748626, 925, 'Континентальная сеть'),
(73, 'Continental Farm', 8, 23457.28, 34.98598462, 930, 'Континентальная ферма'),
(74, 'Continental Hub', 8, 26975.87, 39.18430277, 935, 'Континентальный хаб'),
(75, 'Continental Datacenter', 8, 31022.25, 43.88641910, 940, 'Континентальный ДЦ'),
(76, 'Intercontinental Node', 8, 35675.59, 49.15278940, 945, 'Межконтинент. узел'),
(77, 'Intercontinental Hub', 8, 41026.93, 55.05112412, 950, 'Межконтинент. хаб'),
(78, 'Intercontinental DC', 8, 47180.97, 61.65725902, 955, 'Межконтинент. ДЦ'),
(79, 'Global Node v1', 8, 54258.12, 69.05613010, 960, 'Глобальный узел v1'),
(80, 'Global Node v2', 8, 62396.83, 77.34286571, 965, 'Глобальный узел v2'),
(81, 'Global Grid', 9, 71756.36, 86.62400960, 1130, 'Глобальная сеть'),
(82, 'Global Farm', 9, 82519.81, 97.01889075, 1135, 'Глобальная ферма'),
(83, 'Global Hub', 9, 94897.78, 108.66115764, 1140, 'Глобальный хаб'),
(84, 'Global Datacenter', 9, 109132.45, 121.70049656, 1145, 'Глобальный датацентр'),
(85, 'Worldwide Node', 9, 125502.32, 136.30455614, 1150, 'Всемирный узел'),
(86, 'Worldwide Grid', 9, 144327.67, 152.66110288, 1155, 'Всемирная сеть'),
(87, 'Worldwide Farm', 9, 165976.82, 170.98043523, 1160, 'Всемирная ферма'),
(88, 'Worldwide Hub', 9, 190873.35, 191.49808745, 1165, 'Всемирный хаб'),
(89, 'Worldwide Datacenter', 9, 219504.35, 214.47785795, 1170, 'Всемирный датацентр'),
(90, 'Planetary Node', 9, 252430.00, 240.21520090, 1175, 'Планетарный узел'),
(91, 'Planetary Grid', 10, 290294.50, 269.04102501, 1360, 'Планетарная сеть'),
(92, 'Planetary Farm', 10, 333838.68, 301.32594801, 1365, 'Планетарная ферма'),
(93, 'Planetary Hub', 10, 383914.48, 337.48506177, 1370, 'Планетарный хаб'),
(94, 'Planetary Datacenter', 10, 441501.65, 377.98326918, 1375, 'Планетарный датацентр'),
(95, 'Solar Node', 10, 507726.90, 423.34126148, 1380, 'Солнечный узел'),
(96, 'Solar Grid', 10, 583885.94, 474.14221286, 1385, 'Солнечная сеть'),
(97, 'Solar Farm', 10, 671468.83, 531.03927840, 1390, 'Солнечная ферма'),
(98, 'Solar Hub', 10, 772189.15, 594.76399181, 1395, 'Солнечный хаб'),
(99, 'Solar Datacenter', 10, 888017.52, 666.13567083, 1400, 'Солнечный датацентр'),
(100, 'OVK Singularity', 10, 1021220.15, 746.07195133, 1405, 'Сингулярность OVK — абсолютная мощь')
ON CONFLICT (id) DO UPDATE SET
    name = EXCLUDED.name,
    tier = EXCLUDED.tier,
    price_ovk = EXCLUDED.price_ovk,
    ovk_per_minute = EXCLUDED.ovk_per_minute,
    power_watts = EXCLUDED.power_watts,
    description = EXCLUDED.description;

CREATE OR REPLACE FUNCTION calculate_offline_earnings(p_user_id UUID)
RETURNS DECIMAL AS $$
DECLARE
    v_last_sync TIMESTAMPTZ;
    v_minutes_offline DECIMAL;
    v_total_ovk_per_minute DECIMAL;
    v_earnings DECIMAL;
BEGIN
    SELECT last_sync_at INTO v_last_sync
    FROM profiles WHERE id = p_user_id;

    v_minutes_offline := LEAST(
        EXTRACT(EPOCH FROM (NOW() - v_last_sync)) / 60,
        1440
    );

    SELECT COALESCE(SUM(m.ovk_per_minute), 0) INTO v_total_ovk_per_minute
    FROM user_miners um
    JOIN miners m ON m.id = um.miner_id
    WHERE um.user_id = p_user_id AND um.slot_index IS NOT NULL;

    v_earnings := v_minutes_offline * v_total_ovk_per_minute * 0.5;

    RETURN v_earnings;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE FUNCTION sync_player_state(p_user_id UUID)
RETURNS TABLE(
    balance DECIMAL,
    offline_earnings DECIMAL,
    minutes_offline DECIMAL
) AS $$
DECLARE
    v_offline_earnings DECIMAL;
    v_last_sync TIMESTAMPTZ;
    v_minutes_offline DECIMAL;
    v_new_balance DECIMAL;
BEGIN
    SELECT last_sync_at INTO v_last_sync
    FROM profiles WHERE id = p_user_id;

    v_minutes_offline := LEAST(
        EXTRACT(EPOCH FROM (NOW() - v_last_sync)) / 60,
        1440
    );

    v_offline_earnings := calculate_offline_earnings(p_user_id);

    UPDATE profiles
    SET
        balance_ovk = balance_ovk + v_offline_earnings,
        last_sync_at = NOW(),
        updated_at = NOW()
    WHERE id = p_user_id
    RETURNING balance_ovk INTO v_new_balance;

    RETURN QUERY SELECT v_new_balance, v_offline_earnings, v_minutes_offline;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION calculate_offline_earnings(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION sync_player_state(UUID) TO authenticated;

CREATE INDEX IF NOT EXISTS idx_miners_tier ON public.miners(tier);
CREATE INDEX IF NOT EXISTS idx_user_miners_slot ON public.user_miners(user_id, slot_index);
