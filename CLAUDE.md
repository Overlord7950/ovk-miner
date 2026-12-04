# OVK Miner - Architecture & Game Logic Rules

## Project Overview

**OVK Miner** — кроссплатформенная веб-игра (симулятор майнинг-офиса), работающая в браузере на ПК и телефоне с единым облачным аккаунтом и прогрессом.

---

## Tech Stack

- **Framework**: Next.js 14+ (App Router)
- **Language**: TypeScript (strict mode)
- **Styling**: Tailwind CSS 3.4+
- **Database/Auth**: Supabase (PostgreSQL + Auth)
- **State Management**: React Context + Server Actions
- **PWA**: next-pwa для manifest и service worker

---

## Project Structure

```
ovk-miner/
├── CLAUDE.md                    # This file - architecture rules
├── README.md                    # Setup instructions
├── package.json
├── next.config.js
├── tailwind.config.ts
├── tsconfig.json
├── .env.local.example           # Template for Supabase keys
│
├── supabase/
│   └── schema.sql               # Database schema (run in Supabase SQL Editor)
│
├── public/
│   ├── manifest.json            # PWA manifest
│   ├── icons/                   # PWA icons (192x192, 512x512)
│   └── miners/                  # Miner images (optional)
│
├── src/
│   ├── app/
│   │   ├── layout.tsx           # Root layout with providers
│   │   ├── page.tsx             # Landing / redirect to office
│   │   ├── globals.css          # Tailwind imports
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── register/page.tsx
│   │   ├── office/
│   │   │   └── page.tsx         # Main game screen (office view)
│   │   └── shop/
│   │       └── page.tsx         # Miner shop
│   │
│   ├── components/
│   │   ├── ui/                  # Generic UI components (Button, Card, etc.)
│   │   ├── office/              # Office-specific components
│   │   │   ├── OfficeGrid.tsx   # Visual grid with miner slots
│   │   │   ├── MinerSlot.tsx    # Single slot (empty or with miner)
│   │   │   └── StatsPanel.tsx   # Balance, OVK/min, power usage
│   │   ├── shop/
│   │   │   ├── MinerCard.tsx    # Shop item display
│   │   │   └── ShopGrid.tsx     # Grid of available miners
│   │   └── layout/
│   │       ├── Header.tsx       # Navigation header
│   │       └── MobileNav.tsx    # Bottom navigation for mobile
│   │
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts        # Browser Supabase client
│   │   │   ├── server.ts        # Server-side Supabase client
│   │   │   └── middleware.ts    # Auth middleware helper
│   │   ├── game/
│   │   │   ├── miners-data.ts   # Catalog of all 100 miners
│   │   │   ├── economy.ts       # Price/income calculations
│   │   │   └── offline.ts       # Offline earnings calculator
│   │   └── utils.ts             # Generic helpers
│   │
│   ├── hooks/
│   │   ├── useProfile.ts        # Player profile & balance
│   │   ├── useMiners.ts         # Player's owned miners
│   │   └── useGameLoop.ts       # Real-time balance updates
│   │
│   ├── context/
│   │   └── GameContext.tsx      # Global game state provider
│   │
│   ├── actions/
│   │   ├── auth.ts              # Server actions for auth
│   │   ├── miners.ts            # Buy/place/remove miner actions
│   │   └── sync.ts              # Sync progress, calculate offline
│   │
│   └── types/
│       ├── database.ts          # Supabase generated types
│       └── game.ts              # Game-specific types
│
└── middleware.ts                # Next.js middleware for auth protection
```

---

## Database Schema

### Tables

1. **profiles** — Player data (extends Supabase auth.users)
   - `id` (UUID, FK to auth.users)
   - `username` (optional display name)
   - `balance_ovk` (DECIMAL, current OVK balance)
   - `last_sync_at` (TIMESTAMPTZ, for offline calculation)
   - `office_slots` (INT, number of available slots, default 6)
   - `created_at`, `updated_at`

2. **miners** — Catalog of all 100 miner types (read-only reference)
   - `id` (INT, 1-100)
   - `name` (miner name)
   - `tier` (1-10)
   - `price_ovk` (DECIMAL)
   - `ovk_per_minute` (DECIMAL)
   - `power_watts` (INT)
   - `image_url` (optional)

3. **user_miners** — Player's owned/placed miners
   - `id` (UUID)
   - `user_id` (UUID, FK to profiles)
   - `miner_id` (INT, FK to miners)
   - `slot_index` (INT nullable, null = inventory, number = placed in slot)
   - `purchased_at` (TIMESTAMPTZ)

---

## Game Economy Rules

### Base Values
- **Starter miner (#1)**: 0.01 OVK/min, costs 1 OVK, tier 1, 10W
- **Starting balance**: 1 OVK (enough to buy first miner)
- **Starting slots**: 6 (can be upgraded later)

### Miner Progression Formula (100 miners)

For miner `i` (1 to 100):

```typescript
// Tier: 1-10, every 10 miners = new tier
tier = Math.ceil(i / 10)

// Price: exponential growth
price = 1 * (1.15 ^ (i - 1))  // ~$1 to ~$1,174,313 for miner 100

// Income: exponential growth, slightly slower than price
ovk_per_minute = 0.01 * (1.12 ^ (i - 1))  // ~0.01 to ~8,467 OVK/min

// Power consumption: linear + tier bonus
power_watts = 10 + (i - 1) * 5 + (tier - 1) * 20
```

This ensures:
- Early miners: cheap, quick to buy, low income
- Mid-game: noticeable investment, meaningful returns
- Late-game: expensive, high-reward miners
- ROI roughly consistent (~100-150 minutes per miner)

### Offline Earnings

When player logs in:
1. Calculate `minutes_offline = (now - last_sync_at) / 60000`
2. Cap offline time at 24 hours (1440 minutes) to prevent abuse
3. Calculate `total_ovk_per_minute` from all placed miners
4. Add `minutes_offline * total_ovk_per_minute * 0.5` (50% offline efficiency)
5. Update `balance_ovk` and `last_sync_at`

---

## UI/UX Rules

### Responsive Design (Mobile-First)

1. **Office Grid**: 
   - Mobile: 2 columns, touch-friendly slots
   - Tablet: 3 columns
   - Desktop: 4-6 columns

2. **Stats Panel**: Always visible (top on mobile, sidebar on desktop)

3. **Navigation**:
   - Mobile: Bottom tab bar (Office, Shop, Profile)
   - Desktop: Top header with links

### Visual Feedback

- Balance updates in real-time (tick every second)
- Miners show animated "working" state when placed
- Purchase confirmation with sound/haptic (optional)

---

## Security Rules

1. **Never trust client**: All balance changes via Server Actions
2. **Row Level Security**: Users can only read/write their own data
3. **Validate purchases server-side**: Check balance >= price before deducting
4. **Rate limiting**: Implement on purchase actions (optional for MVP)

---

## Development Commands

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Type check
npm run typecheck
```

---

## Environment Variables

Required in `.env.local`:

```
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
```

---

## Conventions

1. **Files**: kebab-case for files, PascalCase for components
2. **Types**: Prefix with `T` for types, `I` for interfaces (optional, be consistent)
3. **Imports**: Use `@/` alias for `src/`
4. **Comments**: Russian for game logic explanations, English for code docs
5. **Commits**: Conventional commits (feat:, fix:, docs:, etc.)
