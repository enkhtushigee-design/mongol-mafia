# МАФИ — Монгол Mafia

Сервэрээр удирдагддаг, хүн зохион байгуулагчгүй Монгол Mafia (Хулгайч) тоглоом.
Тоглогчид гар утсаараа орж, нэрээ бичээд шууд тоглоно. Бүх дүрийн хуваарилалт,
шөнийн дараалал ("Хот унтаарай" → "Хулгайч сэрээрэй" → ... → "Хот сэрээрэй"),
санал хураалт, ялалтын нөхцөл зэргийг сервер бүрэн автоматаар удирдана.

- **Frontend/Backend:** Next.js 16 (App Router) + TypeScript + Tailwind CSS 4
- **Realtime backend:** Supabase (Postgres + Auth (anonymous) + Realtime Broadcast)
- **Tests:** Vitest — `npm test` (see `tests/`, covers role distribution, Joker
  logic, unanimous night consensus, privacy isolation, voting, win conditions,
  reconnect, and Play Again reset)

No accounts, no passwords — a player only ever types a display name. Identity
across refresh/reconnect comes from a Supabase **anonymous** auth session
(no email, no login screen), which is what lets the server tell players
apart securely without an account system.

---

## 1. Local setup

```bash
npm install
```

## 2. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) → **New project**. Pick any name/region,
   set a database password (you won't need it again — this app never connects
   directly to Postgres, only through the Supabase API).
2. Wait for the project to finish provisioning (~2 minutes).

## 3. Run the database schema

1. In the Supabase dashboard, open **SQL Editor** → **New query**.
2. Paste the entire contents of [`supabase/schema.sql`](./supabase/schema.sql)
   and click **Run**.
   - This creates all tables (`rooms`, `players`, `player_roles`,
     `night_actions`, `votes`, `game_events`) with Row Level Security
     enabled and **no** client-facing policies — every table is only
     readable/writable by the server's service-role key. Nothing a browser
     can query directly.
   - It also adds two Realtime Authorization policies on
     `realtime.messages` so a phone can only ever subscribe to its **own**
     private channel and the public channel for a room it's actually in —
     see the comments at the top of the file for the full security model.

## 4. Enable Anonymous Sign-ins

The app uses Supabase's **anonymous auth** so players never see a login
screen, yet the server still gets a real, unforgeable identity per phone
(this is what makes reconnect safe and what the Realtime privacy policies
are keyed on).

1. In the dashboard: **Authentication** → **Sign In / Providers** →
   **Anonymous Sign-ins** → toggle **Enable**.

That's the only auth setting you need — no email templates, no OAuth apps.

## 5. Copy your API keys

1. **Project Settings** → **API**.
2. Copy the **Project URL**, the **`anon` `public`** key, and the
   **`service_role` `secret`** key.
3. In this project folder, copy the example env file and fill it in:

```bash
cp .env.local.example .env.local
```

```env
NEXT_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-public-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret-key
```

⚠️ `SUPABASE_SERVICE_ROLE_KEY` is a secret with full database access — it has
no `NEXT_PUBLIC_` prefix on purpose, so Next.js never ships it to the
browser, and it's only ever imported from files marked `import "server-only"`.
Never commit `.env.local` (already gitignored) and never paste that key into
client-side code.

## 6. Run it

```bash
npm run dev
```

Open `http://localhost:3000` on your computer, and on your phone open
`http://<your-computer's-LAN-IP>:3000` (same Wi-Fi) to test with a real
second device. Create a room on one device, join with the room code on the
others.

## 7. Run the tests

```bash
npm test
```

These are pure unit tests against the game engine (`src/lib/game/*`) — no
Supabase project needed to run them. They cover the full acceptance scenario
from the spec (9 players, 1 Joker choosing Цагдаа, unanimous Хулгайч/Цагдаа
consensus, privacy isolation between groups, Doctor protection, vote ties,
all three win conditions, reconnect, and Play Again reset).

## 8. Deploy

Any Next.js host works (Vercel is the simplest — this project has the Vercel
MCP tools available if you want help with that). Set the same three
environment variables in your host's dashboard. No other infrastructure is
needed — Supabase hosts the database and the realtime server.

---

## How privacy actually works (not just CSS)

Every table has Row Level Security **enabled with zero policies** for
`anon`/`authenticated` — a browser can never read `player_roles`,
`night_actions`, or `votes` directly, full stop. All game logic runs in
Next.js API routes (`src/app/api/rooms/**`) using the service-role key, which
is the only thing allowed to touch these tables.

After every mutation, the server computes exactly what each client is
allowed to see (`src/lib/game/authorize.ts`) and pushes it over two kinds of
**private** Supabase Realtime Broadcast channels:

- `room:{code}` — public info only (player list, phase, timers, public
  reveals). Anyone in the room may subscribe.
- `player:{playerId}` — that player's own role, their awake-group's live
  selections/confirmations (only while they're actually in that group),
  their police investigation result, their own vote status. Nobody else can
  subscribe to this channel — `supabase/schema.sql` has RLS policies on
  `realtime.messages` that check the subscriber's real (anonymous-auth)
  identity against the room's player list before allowing the subscription.

So unauthorized data is never serialized for a given recipient in the first
place — it isn't sent and then hidden by the UI.

## Project structure

```
src/lib/game/         Pure, server-authoritative game engine (no DB/HTTP deps)
  types.ts              Core types (Role, Phase, RoomState, ...)
  roleDistribution.ts    The exact predefined role table (5–20 players)
  assignRoles.ts          Random, server-side role assignment
  awakeGroup.ts            Who's awake for a given night phase (incl. Joker)
  engine.ts                 The state machine: startGame, night phases,
                             voting, win conditions, resetGame, tick, ...
  authorize.ts               Builds each client's authorized public/private view
  broadcast.ts                 Publishes those views over private Realtime channels
  repository.ts                 The only file that talks to Postgres (service role)
  http.ts                        Shared plumbing for API routes (auth, persist, broadcast)

src/app/api/rooms/     REST API routes — thin wrappers around the engine
src/app/(pages)/       Home, create, join, and the room/game screen (Mongolian UI)
src/lib/hooks/useRoom.ts   Client hook: realtime subscriptions + server clock polling
supabase/schema.sql    Full DB schema, RLS, and Realtime Authorization policies
tests/                 Vitest unit tests for the engine
```
