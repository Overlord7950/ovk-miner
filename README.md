# OVK Miner

Кроссплатформенная веб-игра — симулятор майнинг-офиса. Играйте на компьютере и телефоне с единым облачным аккаунтом.

## Быстрый старт

### 1. Установка зависимостей

```bash
npm install
```

### 2. Настройка Supabase

1. Создайте проект на [supabase.com](https://supabase.com)
2. Перейдите в **SQL Editor** и выполните файлы из `supabase/` строго в этом порядке (все миграции идемпотентны, их можно запускать повторно):
   1. `schema.sql` — профили, каталог 100 майнеров, `user_miners`, триггер создания профиля
   2. `admin-migration.sql`, `admin_2fa.sql`, `admin_ban.sql` — роли, OTP-коды и баны для /admin
   3. `game-settings-migration.sql` — `game_settings` (включая `music_config`), имя, уровень и комнаты
   4. `night-cycle-migration.sql` — аркады, декор, слияние майнеров
   5. `racks-decor-migration.sql` — стеллажи и магазин декора
   6. `admin-catalog-migration.sql` — генераторы, `user_generators`, `rack_items`, поля для контента из /admin
   7. `sell-miner-migration.sql` — атомарная продажа майнеров
   8. `progression-migration.sql` — прокачка +3, миссии, достижения, уровни и рейтинг
   9. `economy-hardening-migration.sql` — **последней**: серверный буфер добычи, мини-буст, штраф 50% при дефиците мощности, атомарные покупки и защита баланса. Создаёт таблицу `miner_buffers` (свой буфер у каждого майнера: ёмкость = доход × 500 мин, №1 вмещает 5 OVK и даёт 50 EXP), RPC `release_miner` / `get_miner_buffers` и админские RPC `admin_set_progress`, `admin_reset_buffers`, `admin_grant_miner`. Старый общий буфер переносится автоматически и забирается кнопкой «Собрать всё». Файл можно выполнять повторно

   10. `office-systems-migration.sql` — после economy-hardening: режимы пула (OVK / EXP / детали), температура и обслуживание офиса, кулеры, бонусы заполненных стеллажей, разбор майнеров на детали и прокачка за детали, «Миграция дата-центра» (престиж), авто-заполнение слотов, сбор только полных буферов, карточки игроков рейтинга и журнал `security_events` для подозрительных запросов. Файл можно выполнять повторно; если вы заново выполнили economy-hardening-migration.sql, выполните после него и этот файл
   11. `catalog-delete-migration.sql` — флаг `is_active` («в продаже») для генераторов, декора и стеллажей, запрет покупки снятых с продажи позиций и серверное удаление позиций каталога из /admin (с подсчётом владельцев и компенсацией цены). Файл можно выполнять повторно
   12. `donate-migration.sql` — Gems и VIP в профиле, наборы, промокоды, сезонный пропуск на 30 уровней, кейсы Mystery Rigs и RPC `complete_donate_order`. Файл можно выполнять повторно
   13. `promo-only-migration.sql` — после donate-migration: донат только через промокоды. Промокод получает название, может выдавать VIP-доступ к Сезонному пропуску и целый набор, история активаций хранит, что было начислено; внешние шлюзы отключаются. Файл можно выполнять повторно
   14. `growth-migration.sql` — после promo-only: открытие комнат 2 и 3 по уровню, за OVK или Gems (`unlock_room_v2`), слияние 3 копий с расходом деталей, P2P-биржа (`market_listings`, комиссия 5%, атомарные `market_create_listing`, `market_buy_listing`, `market_cancel_listing`), призы топ-10 лидерборда (`leaderboard_awards`, `award_leaderboard`) и расширенная карточка игрока. Файл можно выполнять повторно
   15. `rooms-social-migration.sql` — после growth: отдельные стеллажи и слоты для каждой комнаты (комнаты 2 и 3 начинаются пустыми, `buy_room_rack`), декор привязан к комнате и новый слот «Стол», одноразовые социальные миссии (`social_missions`, `claim_social_mission`) и недостающие колонки `game_settings` для настроек музыки. Файл можно выполнять повторно
   16. `bloom-core-sprite.sql` — **самой последней**: ставит майнерам Bloom Core 33-кадровую анимацию `/miners/bloom-core.png#strip=33` (кадры из `info/BloomCore`) и показывает обновлённые строки. Файл можно выполнять повторно

   Если какой-то шаг пропущен, игра покажет, какой именно файл нужно выполнить (например «Таблица user_generators не найдена. Выполните supabase/admin-catalog-migration.sql»).
3. Скопируйте `.env.local.example` в `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```
4. Вставьте ваши ключи из Supabase Dashboard > Project Settings > API:
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — publishable key (`sb_publishable_…`) или legacy anon key (`eyJ…`)
   - `SUPABASE_SERVICE_ROLE_KEY` — secret key (`sb_secret_…`) или legacy service_role key; нужен только серверу (админка, трекинг миссий), никогда не делайте его `NEXT_PUBLIC_`
   - `ADMIN_SESSION_SECRET` — случайная строка от 32 символов (`openssl rand -hex 32`)

   При неверных или шаблонных значениях игра покажет, какая переменная не так. После правки `.env.local` перезапустите `npm run dev`.

### 3. Запуск

```bash
npm run dev
```

Откройте [http://localhost:3000](http://localhost:3000) в браузере.

## Игровая механика

### Валюта: OVK
- Стартовый баланс: **1 OVK**
- Самый простой майнер (#1) приносит **0.01 OVK/мин**
- Всего 100 различных майнеров с 10 уровнями (тирами)

### Офис
- 6 слотов для размещения майнеров (расширяемо)
- Визуальное отображение майнеров с анимацией работы
- Статистика: баланс, доход/мин, энергопотребление

### Прогресс
- Прогресс сохраняется в облаке (Supabase)
- Оффлайн-добыча: 50% эффективности, максимум 24 часа
- Единый аккаунт для ПК и мобильных устройств

## Структура проекта

```
src/
├── app/           # Next.js App Router страницы
├── components/    # React компоненты
├── lib/           # Утилиты и Supabase клиент
├── hooks/         # React хуки
├── context/       # Контексты (GameContext)
├── actions/       # Server Actions
└── types/         # TypeScript типы
```

## Команды

```bash
npm run dev       # Разработка
npm run build     # Сборка
npm run start     # Продакшн сервер
npm run lint      # Линтинг
npm run typecheck # Проверка типов
```

## Технологии

- **Next.js 14** (App Router)
- **TypeScript**
- **Tailwind CSS**
- **Supabase** (Auth + PostgreSQL)
- **PWA Ready**

## Лицензия

MIT
