-- =====================================================================================
-- МОНГОЛ МАФИ — Supabase schema
-- Server-authoritative multiplayer Mafia game.
--
-- SECURITY MODEL
-- ---------------
-- 1. Every table has RLS enabled with NO select/insert/update/delete policies granted
--    to `anon` or `authenticated`. That means browser clients (using the anon key)
--    can NEVER read or write these tables directly through PostgREST. All reads and
--    writes happen through Next.js API routes using the `service_role` key, which
--    bypasses RLS and performs full server-side validation (see src/lib/game/engine.ts).
--
-- 2. Player identity comes from Supabase Anonymous Auth (auth.signInAnonymously()).
--    There is no email/password/account — just an anonymous, persistent auth.uid()
--    per browser, which the server maps to a `players` row. This satisfies "no
--    account system" while still giving us a real, unforgeable identity for
--    authorization checks.
--
-- 3. Realtime updates never use `postgres_changes` (which would leak whole rows,
--    including secret columns, to anyone subscribed). Instead, the server computes
--    a per-recipient-authorized payload after every state change and pushes it over
--    Realtime Broadcast on two kinds of PRIVATE, RLS-authorized channels:
--      - `room:{code}`      -> public info only (player list, phase, timers, public events)
--      - `player:{playerId}` -> that player's own private view (role, awake-group info,
--                                investigation results, own vote confirmation, etc.)
--    The RLS policies on `realtime.messages` below ensure a client can only ever
--    subscribe to `room:{code}` for a room they belong to, and `player:{playerId}`
--    for their OWN player id — never anyone else's. Clients can never publish
--    broadcasts (no insert policy is granted); only the server (service_role) can.
--
-- Run this whole file once in the Supabase SQL Editor of a fresh project.
-- =====================================================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------
-- ENUM-like check constraints (kept as text + check for easy evolution)
-- ------------------------------------------------------------------

-- rooms.status:   'LOBBY' | 'IN_PROGRESS' | 'GAME_OVER'
-- rooms.phase:    'LOBBY' | 'COUNTDOWN' | 'ROLE_SETUP' | 'JOKER_SETUP' | 'NIGHT_INTRO'
--                 | 'HULGAICH_PHASE' | 'DOCTOR_PHASE' | 'POLICE_PHASE' | 'MORNING'
--                 | 'DISCUSSION' | 'VOTING' | 'VOTE_RESULT' | 'GAME_OVER'
-- players.role:   'HULGAICH' | 'POLICE' | 'DOCTOR' | 'CITIZEN' | 'JOKER'
-- players.joker_group: 'HULGAICH' | 'DOCTOR' | 'POLICE' | 'SLEEP' | null (non-Joker)

-- ------------------------------------------------------------------
-- rooms
-- ------------------------------------------------------------------
create table if not exists public.rooms (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique,
  status           text not null default 'LOBBY'
                     check (status in ('LOBBY','IN_PROGRESS','GAME_OVER')),
  phase            text not null default 'LOBBY'
                     check (phase in (
                       'LOBBY','COUNTDOWN','ROLE_SETUP','JOKER_SETUP','NIGHT_INTRO','HULGAICH_PHASE',
                       'DOCTOR_PHASE','POLICE_PHASE','MORNING','DISCUSSION','VOTING',
                       'VOTE_RESULT','GAME_OVER'
                     )),
  day_number       int not null default 0,
  night_number     int not null default 0,
  phase_started_at timestamptz not null default now(),
  phase_ends_at    timestamptz,
  settings         jsonb not null default '{
    "discussionSeconds": 180,
    "nightActionSeconds": 90,
    "votingSeconds": 60,
    "doctorCanSelfProtect": true,
    "jokerEnabled": true
  }'::jsonb,
  winner           text check (winner in ('TOWN','HULGAICH','JOKER')),
  round_seed       int not null default 1, -- increments every "play again" reset
  -- Ephemeral, request-scoped resolution state. All of it is either fully public
  -- once set (lastNightResult/lastVoteResult are the public morning/vote
  -- announcements) or already access-controlled at read time by authorize.ts
  -- (lastPoliceResult is only ever forwarded to the police group's private
  -- channel — storing it here does not, by itself, expose it to anyone).
  -- No inline `references public.players` here on purpose: rooms and players
  -- reference each other (players.room_id -> rooms.id), so one of the two FKs
  -- has to be added after both tables exist. See the ALTER TABLE right after
  -- the players table below.
  pending_hulgaich_target uuid,
  pending_doctor_target   uuid,
  last_night_result       jsonb,
  last_police_result      jsonb,
  last_vote_result        jsonb,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index if not exists idx_rooms_code on public.rooms (code);

-- ------------------------------------------------------------------
-- players
-- ------------------------------------------------------------------
create table if not exists public.players (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid not null references public.rooms (id) on delete cascade,
  user_id        uuid not null references auth.users (id) on delete cascade,
  display_name   text not null check (char_length(trim(display_name)) between 1 and 24),
  is_alive       boolean not null default true,
  is_ready       boolean not null default false,
  -- "Connected" is derived from recency of this timestamp (see src/lib/game/repository.ts),
  -- not stored as a separate boolean, so it can never drift out of sync. Every client
  -- polling /api/rooms/[code]/tick touches this — that poll doubles as the heartbeat.
  last_heartbeat_at timestamptz not null default now(),
  revealed_role  text check (revealed_role in ('HULGAICH','POLICE','DOCTOR','CITIZEN','JOKER')),
  joined_at      timestamptz not null default now(),
  left_at        timestamptz,
  unique (room_id, user_id)
);

create index if not exists idx_players_room on public.players (room_id);

-- Case-insensitive "name already taken in this room" check. Postgres doesn't
-- allow an expression like lower(display_name) inside an inline UNIQUE(...)
-- table constraint (only plain column names), so this has to be a separate
-- unique expression index instead.
create unique index if not exists idx_players_room_name_ci
  on public.players (room_id, lower(display_name));

-- Now that public.players exists, add back the two rooms -> players foreign
-- keys deferred from the rooms table definition above (see comment there).
alter table public.rooms drop constraint if exists rooms_pending_hulgaich_target_fkey;
alter table public.rooms
  add constraint rooms_pending_hulgaich_target_fkey
  foreign key (pending_hulgaich_target) references public.players (id) on delete set null;

alter table public.rooms drop constraint if exists rooms_pending_doctor_target_fkey;
alter table public.rooms
  add constraint rooms_pending_doctor_target_fkey
  foreign key (pending_doctor_target) references public.players (id) on delete set null;

-- ------------------------------------------------------------------
-- player_roles — SECRET. Never exposed via any client-readable policy.
-- ------------------------------------------------------------------
create table if not exists public.player_roles (
  player_id    uuid primary key references public.players (id) on delete cascade,
  room_id      uuid not null references public.rooms (id) on delete cascade,
  role         text not null check (role in ('HULGAICH','POLICE','DOCTOR','CITIZEN','JOKER')),
  joker_group  text check (joker_group in ('HULGAICH','DOCTOR','POLICE','SLEEP')),
  created_at   timestamptz not null default now()
);

create index if not exists idx_player_roles_room on public.player_roles (room_id);

-- ------------------------------------------------------------------
-- night_actions — per-night, per-phase, per-actor target selection.
-- ------------------------------------------------------------------
create table if not exists public.night_actions (
  id               uuid primary key default gen_random_uuid(),
  room_id          uuid not null references public.rooms (id) on delete cascade,
  night_number     int not null,
  phase            text not null check (phase in ('HULGAICH','DOCTOR','POLICE')),
  player_id        uuid not null references public.players (id) on delete cascade,
  target_player_id uuid references public.players (id) on delete cascade,
  confirmed        boolean not null default false,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (room_id, night_number, phase, player_id)
);

create index if not exists idx_night_actions_lookup
  on public.night_actions (room_id, night_number, phase);

-- ------------------------------------------------------------------
-- votes — day voting. voter -> target. Never exposed individually to clients.
-- ------------------------------------------------------------------
create table if not exists public.votes (
  id               uuid primary key default gen_random_uuid(),
  room_id          uuid not null references public.rooms (id) on delete cascade,
  day_number       int not null,
  voter_id         uuid not null references public.players (id) on delete cascade,
  target_player_id uuid not null references public.players (id) on delete cascade,
  created_at       timestamptz not null default now(),
  unique (room_id, day_number, voter_id)
);

create index if not exists idx_votes_lookup on public.votes (room_id, day_number);

-- ------------------------------------------------------------------
-- game_events — public + targeted-private event log (also used to
-- restore state like "your last investigation result" on reconnect).
-- ------------------------------------------------------------------
create table if not exists public.game_events (
  id                 uuid primary key default gen_random_uuid(),
  room_id            uuid not null references public.rooms (id) on delete cascade,
  event_type         text not null,
  payload            jsonb not null default '{}'::jsonb,
  visibility         text not null default 'public' check (visibility in ('public','private')),
  visible_to_player  uuid references public.players (id) on delete cascade,
  created_at         timestamptz not null default now()
);

create index if not exists idx_game_events_room on public.game_events (room_id, created_at);

-- ------------------------------------------------------------------
-- updated_at maintenance
-- ------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_rooms_touch on public.rooms;
create trigger trg_rooms_touch before update on public.rooms
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_night_actions_touch on public.night_actions;
create trigger trg_night_actions_touch before update on public.night_actions
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------------
-- RLS: enabled everywhere, NO policies for anon/authenticated.
-- Only the service_role key (used server-side only) can read/write.
-- ------------------------------------------------------------------
alter table public.rooms         enable row level security;
alter table public.players       enable row level security;
alter table public.player_roles  enable row level security;
alter table public.night_actions enable row level security;
alter table public.votes         enable row level security;
alter table public.game_events   enable row level security;

-- (Intentionally no CREATE POLICY statements for these tables — default-deny.)

-- ------------------------------------------------------------------
-- REALTIME AUTHORIZATION (private broadcast channels)
-- ------------------------------------------------------------------
-- RLS is already enabled by default on realtime.messages. We add SELECT
-- (receive) policies scoped to `authenticated` (Supabase anonymous-auth
-- sessions are `authenticated` with is_anonymous = true, so auth.uid()
-- works normally). We grant NO insert policy, so clients can never
-- publish broadcasts themselves — only the server (service_role, which
-- bypasses RLS) can send() on these channels.

drop policy if exists "room members can receive room broadcasts" on realtime.messages;
create policy "room members can receive room broadcasts"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) like 'room:%'
  and exists (
    select 1
    from public.players p
    join public.rooms r on r.id = p.room_id
    where r.code = split_part((select realtime.topic()), ':', 2)
      and p.user_id = auth.uid()
  )
);

drop policy if exists "player can receive own private broadcasts" on realtime.messages;
create policy "player can receive own private broadcasts"
on realtime.messages
for select
to authenticated
using (
  realtime.messages.extension = 'broadcast'
  and (select realtime.topic()) like 'player:%'
  and exists (
    select 1
    from public.players p
    where p.id::text = split_part((select realtime.topic()), ':', 2)
      and p.user_id = auth.uid()
  )
);

-- ------------------------------------------------------------------
-- Cleanup: delete stale rooms. Call periodically (e.g. via pg_cron,
-- or from a scheduled Vercel Cron hitting an API route) — not required
-- for local development.
-- ------------------------------------------------------------------
create or replace function public.cleanup_stale_rooms()
returns void language sql as $$
  delete from public.rooms
  where updated_at < now() - interval '24 hours';
$$;

-- Optional, only works if the pg_cron extension is available on your plan:
-- select cron.schedule('cleanup-stale-mafia-rooms', '0 * * * *', $$select public.cleanup_stale_rooms();$$);
