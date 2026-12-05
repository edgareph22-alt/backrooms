-- Ejecuta esto una vez en Supabase (SQL Editor). Crea el perfil de cada jugador y las compras con dinero real.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "ver mi perfil"        on public.profiles for select using (auth.uid() = id);
create policy "crear mi perfil"      on public.profiles for insert with check (auth.uid() = id);
create policy "actualizar mi perfil" on public.profiles for update using (auth.uid() = id);

-- Compras con dinero real: el jugador SOLO puede leerlas. Quien las escribe es el dueño (panel de Supabase) o un webhook de pagos
-- con la clave service_role. Así nadie puede regalarse la skin desde el navegador.
create table if not exists public.purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  item text not null,
  created_at timestamptz not null default now(),
  unique (user_id, item)
);
alter table public.purchases enable row level security;
create policy "ver mis compras" on public.purchases for select using (auth.uid() = user_id);
