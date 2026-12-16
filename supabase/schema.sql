-- ============================================================================
-- HrlDEV — Supabase Schema (Leads + Cookie-Free Funnel Analytics)
-- Run once in the Supabase SQL Editor.
-- Security model: RLS enabled, anon role has INSERT ONLY (no SELECT/UPDATE/DELETE).
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Leads table
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(trim(name)) between 2 and 120),
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  phone text check (phone is null or char_length(phone) <= 30),
  plan text not null default 'general' check (
    plan in ('general', 'consultatie', 'pagina-prezentare', 'site-corporate', 'aplicatie-web', 'suport')
  ),
  message text not null check (char_length(trim(message)) between 5 and 2000),
  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'won', 'lost')),
  source_page text check (source_page is null or char_length(source_page) <= 200),
  cta_source text check (cta_source is null or char_length(cta_source) <= 80),
  utm_source text check (utm_source is null or char_length(utm_source) <= 120),
  utm_medium text check (utm_medium is null or char_length(utm_medium) <= 120),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) <= 120),
  referrer text check (referrer is null or char_length(referrer) <= 300),
  session_id uuid
);

create index if not exists leads_created_at_idx on public.leads (created_at desc);
create index if not exists leads_status_idx on public.leads (status);

-- 2. Analytics events table (cookie-free sessionStorage funnel telemetry)
create table if not exists public.analytics_events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  session_id uuid not null,
  event_name text not null check (
    event_name in (
      'page_view',
      'cta_click',
      'pricing_select',
      'lightbox_open',
      'lead_modal_open',
      'lead_submit_success',
      'lead_submit_error'
    )
  ),
  page_path text not null check (char_length(page_path) <= 200),
  label text check (label is null or char_length(label) <= 120),
  metadata jsonb not null default '{}'::jsonb check (pg_column_size(metadata) <= 2048),
  utm_source text check (utm_source is null or char_length(utm_source) <= 120),
  utm_medium text check (utm_medium is null or char_length(utm_medium) <= 120),
  utm_campaign text check (utm_campaign is null or char_length(utm_campaign) <= 120),
  referrer text check (referrer is null or char_length(referrer) <= 300)
);

create index if not exists analytics_events_created_at_idx on public.analytics_events (created_at desc);
create index if not exists analytics_events_name_idx on public.analytics_events (event_name, created_at desc);
create index if not exists analytics_events_session_idx on public.analytics_events (session_id);

-- 3. Row Level Security (strict INSERT-only for anon visitors)
alter table public.leads enable row level security;
alter table public.analytics_events enable row level security;

revoke all on public.leads from anon;
revoke all on public.analytics_events from anon;

grant insert on public.leads to anon;
grant insert on public.analytics_events to anon;

drop policy if exists "anon_insert_leads" on public.leads;
create policy "anon_insert_leads"
  on public.leads
  for insert
  to anon
  with check (status = 'new');

drop policy if exists "anon_insert_analytics" on public.analytics_events;
create policy "anon_insert_analytics"
  on public.analytics_events
  for insert
  to anon
  with check (true);

-- 4. Daily lead-conversion funnel view (for Supabase Dashboard / BI tools)
create or replace view public.lead_funnel_daily
with (security_invoker = true) as
select
  date_trunc('day', created_at)::date as day,
  count(distinct session_id) filter (where event_name = 'page_view') as sessions,
  count(distinct session_id) filter (where event_name in ('cta_click', 'pricing_select')) as cta_sessions,
  count(distinct session_id) filter (where event_name = 'lead_modal_open') as modal_sessions,
  count(distinct session_id) filter (where event_name = 'lead_submit_success') as converted_sessions,
  round(
    100.0 * count(distinct session_id) filter (where event_name = 'lead_submit_success')
    / nullif(count(distinct session_id) filter (where event_name = 'page_view'), 0),
    2
  ) as conversion_rate_pct
from public.analytics_events
group by 1
order by 1 desc;
