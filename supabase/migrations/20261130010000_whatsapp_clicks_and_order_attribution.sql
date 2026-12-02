-- 1) Clics en los botones de WhatsApp de la web (sin datos personales).
-- 2) Origen de la visita (anuncio, Instagram, Google…) guardado en cada pedido.

create table if not exists public.whatsapp_click_events (
  id bigint generated always as identity primary key,
  location text not null default '',
  path text not null default '',
  source text not null default '',
  campaign text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists idx_whatsapp_click_events_created on public.whatsapp_click_events(created_at desc);

-- Nadie lee ni escribe la tabla directo: solo a través de la función de abajo.
alter table public.whatsapp_click_events enable row level security;
drop policy if exists "Admins read whatsapp clicks" on public.whatsapp_click_events;
create policy "Admins read whatsapp clicks" on public.whatsapp_click_events for select to authenticated
  using ((select auth.jwt()->'app_metadata'->>'role') = 'admin');

create or replace function public.track_whatsapp_click(p_location text, p_path text default '', p_source text default '', p_campaign text default '')
returns void language sql security definer set search_path = public as $$
  insert into public.whatsapp_click_events(location, path, source, campaign)
  values (left(coalesce(p_location, ''), 20), left(coalesce(p_path, ''), 200), left(coalesce(p_source, ''), 150), left(coalesce(p_campaign, ''), 150));
$$;
grant execute on function public.track_whatsapp_click(text, text, text, text) to anon, authenticated;

alter table public.orders add column if not exists attribution jsonb;
