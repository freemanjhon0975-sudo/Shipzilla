-- Ejecutar una vez para habilitar tarifas y facturas compartidas.
create table if not exists public.calc_config (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

grant select on public.calc_config to anon;
grant select, insert, update on public.calc_config to authenticated;
grant all on public.calc_config to service_role;

alter table public.calc_config enable row level security;

drop policy if exists "calc_config lectura" on public.calc_config;
create policy "calc_config lectura" on public.calc_config
  for select using (true);

drop policy if exists "calc_config escritura staff" on public.calc_config;
create policy "calc_config escritura staff" on public.calc_config
  for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and (p.es_admin or p.es_trabajador)))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and (p.es_admin or p.es_trabajador)));

create table if not exists public.cotizaciones (
  id uuid primary key default gen_random_uuid(),
  numero text not null unique,
  cliente text,
  paquete text,
  modo text not null,
  total numeric(12,2) not null default 0,
  datos jsonb not null default '{}'::jsonb,
  creado_por uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists cotizaciones_cliente_idx on public.cotizaciones (lower(cliente));
create index if not exists cotizaciones_paquete_idx on public.cotizaciones (lower(paquete));

grant select, insert, update, delete on public.cotizaciones to authenticated;
grant all on public.cotizaciones to service_role;

alter table public.cotizaciones enable row level security;

drop policy if exists "cotizaciones staff" on public.cotizaciones;
create policy "cotizaciones staff" on public.cotizaciones
  for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and (p.es_admin or p.es_trabajador)))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and (p.es_admin or p.es_trabajador)));

insert into public.calc_config (id, data)
values ('default', '{}'::jsonb)
on conflict (id) do nothing;
