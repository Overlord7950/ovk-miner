# OVK Miner

Кроссплатформенная веб-игра — симулятор майнинг-офиса. Играйте на компьютере и телефоне с единым облачным аккаунтом.

## Быстрый старт

### 1. Установка зависимостей

```bash
npm install
```

### 2. Настройка Supabase

1. Создайте проект на [supabase.com](https://supabase.com)
2. Перейдите в **SQL Editor** и выполните содержимое файла `supabase/schema.sql`, затем миграции из `supabase/` (в том числе `supabase/admin-catalog-migration.sql` — каталог стеллажей и спрайты для контента из /admin, и `supabase/sell-miner-migration.sql` — атомарная продажа майнеров, и `supabase/progression-migration.sql` — прокачка +3, миссии, достижения, уровни и рейтинг; последней — `supabase/economy-hardening-migration.sql`: серверный буфер добычи с EXP за сбор, мини-буст, штраф 50% при дефиците мощности, атомарные покупки и защита баланса от записи с клиента)
3. Скопируйте `.env.local.example` в `.env.local`:
   ```bash
   cp .env.local.example .env.local
   ```
4. Вставьте ваши ключи из Supabase Dashboard > Project Settings > API:
   - `NEXT_PUBLIC_SUPABASE_URL` — Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` — anon public key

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
