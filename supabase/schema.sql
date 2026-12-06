-- Remember (Trace) MVP schema. Run once in Supabase → SQL editor.
-- Every table has row-level security: a signed-in user can only touch their own rows.

create table if not exists public.schedules (
  user_id uuid primary key references auth.users(id) on delete cascade,
  onboarded boolean not null default false,
  window_start time not null default '20:30',
  window_end time not null default '21:00',
  prompt_mode text not null default 'random' check (prompt_mode in ('set_time','random')),
  activation_mode text not null default 'random' check (activation_mode in ('set_time','random')),
  per_week int not null default 2 check (per_week in (1,2,3,7)),
  activation_days int[] not null default '{0}',
  activation_time time not null default '10:00',
  prompt_paused boolean not null default false,
  activation_paused boolean not null default false,
  timezone text not null default 'UTC',
  pending_prompt_at timestamptz,
  updated_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  entry_date date not null,
  source text not null check (source in ('prompted','self_started')),
  prompted_at timestamptz,
  is_late boolean not null default false,
  input_type text not null check (input_type in ('voice','text')),
  audio_path text,
  transcript text not null,
  is_demo boolean not null default false
);

create table if not exists public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  entry_id uuid not null references public.entries(id) on delete cascade,
  event_date date not null,
  event_type text not null check (event_type in ('social','family','outdoors','food_drink','work_study','health_fitness','travel','hobby','reflection','other')),
  recap text,
  source_text text not null,
  emotion text not null check (emotion in ('positive','negative','neutral')),
  emotion_set_by text not null default 'ai' check (emotion_set_by in ('ai','user')),
  created_at timestamptz not null default now(),
  activated_at timestamptz
);

create table if not exists public.activations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  memory_id uuid not null references public.memories(id) on delete cascade,
  sent_at timestamptz not null default now(),
  opened_at timestamptz,
  message text not null
);

create index if not exists entries_user_idx on public.entries(user_id, created_at desc);
create index if not exists memories_user_idx on public.memories(user_id, event_date desc);
create index if not exists memories_pool_idx on public.memories(user_id) where emotion = 'positive' and activated_at is null;

alter table public.schedules enable row level security;
alter table public.entries enable row level security;
alter table public.memories enable row level security;
alter table public.activations enable row level security;

do $$ declare t text; begin
  foreach t in array array['schedules','entries','memories','activations'] loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- A memory, once shown, stays shown: activated_at can be set but never cleared.
create or replace function public.keep_activated() returns trigger language plpgsql as $$
begin
  if old.activated_at is not null then new.activated_at := old.activated_at; end if;
  -- A label the user set is never overwritten by the AI.
  if old.emotion_set_by = 'user' and new.emotion_set_by = 'ai' then
    new.emotion := old.emotion; new.emotion_set_by := 'user';
  end if;
  return new;
end $$;
drop trigger if exists keep_activated on public.memories;
create trigger keep_activated before update on public.memories for each row execute function public.keep_activated();

-- Private audio bucket: files live under <user_id>/...
insert into storage.buckets (id, name, public) values ('audio','audio', false) on conflict (id) do nothing;
drop policy if exists audio_own on storage.objects;
create policy audio_own on storage.objects for all to authenticated
  using (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'audio' and (storage.foldername(name))[1] = auth.uid()::text);

grant select, insert, update, delete on public.schedules, public.entries, public.memories, public.activations to authenticated;

alter table public.memories add column if not exists tags text[] not null default '{}';
