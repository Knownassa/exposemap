-- ExposeMap owned schema. Lovable-managed migrations live elsewhere; this directory
-- is the reproducible source of truth for the local PostgreSQL/PostGIS MVP.
create extension if not exists postgis;
create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

create table categories (
  id text primary key,
  label text not null unique,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

insert into categories (id, label, sort_order) values
  ('offices-organizations', 'Offices & Organizations', 10),
  ('universities', 'Universities', 20),
  ('hospitals-healthcare', 'Hospitals & Healthcare', 30),
  ('shops', 'Shops', 40),
  ('community-ngos', 'Community & NGOs', 50),
  ('restaurants-cafes', 'Restaurants & Cafés', 60),
  ('hotels', 'Hotels', 70),
  ('government', 'Government & Public Services', 80),
  ('schools', 'Schools', 90),
  ('factories-industry', 'Factories & Industry', 100),
  ('services', 'Services', 110),
  ('culture', 'Culture & Museums', 120),
  ('transport', 'Transport', 130),
  ('other', 'Other Places', 999)
on conflict (id) do nothing;

create table source_records (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  external_id text not null,
  url text,
  license text not null,
  attribution text not null,
  fetched_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  unique (provider, external_id)
);

create table organizations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  website text,
  source_record_id uuid references source_records (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table places (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 1 and 200),
  category_id text not null references categories (id),
  organization_id uuid references organizations (id) on delete set null,
  parent_place_id uuid references places (id) on delete set null,
  kind text not null default 'place'
    check (kind in ('place', 'building', 'branch', 'headquarters', 'office', 'unit', 'facility')),
  unit text,
  floor text,
  location geography (point, 4326) not null,
  longitude double precision not null check (longitude between -180 and 180),
  latitude double precision not null check (latitude between -90 and 90),
  locality text,
  address text,
  postcode text,
  country_code text,
  website text check (website is null or website ~ '^https?://'),
  phone text,
  description text,
  source_record_id uuid references source_records (id) on delete set null,
  source_kind text not null,
  source_external_id text,
  source_url text,
  verification text not null default 'imported'
    check (verification in ('imported', 'community', 'verified', 'claimed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (source_kind, source_external_id)
);

create index places_location_gix on places using gist (location);
create index places_name_trgm_idx on places using gin (name gin_trgm_ops);
create index places_category_idx on places (category_id);
create index places_organization_idx on places (organization_id);
create index places_parent_idx on places (parent_place_id);

create table place_names (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references places (id) on delete cascade,
  name text not null,
  locale text,
  kind text not null default 'alias' check (kind in ('primary', 'alias', 'former')),
  source_record_id uuid references source_records (id) on delete set null,
  created_at timestamptz not null default now()
);

create index place_names_place_idx on place_names (place_id);
create index place_names_trgm_idx on place_names using gin (name gin_trgm_ops);
create unique index place_names_unique_idx on place_names (place_id, lower(name));

create table place_addresses (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references places (id) on delete cascade,
  line1 text,
  line2 text,
  locality text,
  region text,
  postcode text,
  country_code text,
  is_current boolean not null default true,
  source_record_id uuid references source_records (id) on delete set null,
  created_at timestamptz not null default now()
);

create index place_addresses_place_idx on place_addresses (place_id);
create unique index place_addresses_one_current_idx
  on place_addresses (place_id) where is_current;

create table place_location_history (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references places (id) on delete cascade,
  location geography (point, 4326) not null,
  note text,
  source_record_id uuid references source_records (id) on delete set null,
  recorded_at timestamptz not null default now()
);

create index place_location_history_place_idx on place_location_history (place_id);

create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  password_hash text not null,
  role text not null default 'member' check (role in ('member', 'moderator', 'admin')),
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index users_email_lower_unique on users (lower(email));
create index users_role_idx on users (role);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index sessions_user_idx on sessions (user_id);
create index sessions_expiry_idx on sessions (expires_at);

create table audit_log (
  id bigserial primary key,
  actor_user_id uuid references users (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index audit_log_target_idx on audit_log (target_type, target_id);
create index audit_log_created_idx on audit_log (created_at desc);

create table rate_limits (
  scope text not null,
  subject_hash text not null,
  window_start timestamptz not null,
  count integer not null default 0,
  primary key (scope, subject_hash, window_start)
);

create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger organizations_updated_at before update on organizations
  for each row execute function set_updated_at();
create trigger places_updated_at before update on places
  for each row execute function set_updated_at();
create trigger users_updated_at before update on users
  for each row execute function set_updated_at();
