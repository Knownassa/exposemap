create table seo_metadata (
  place_id uuid primary key references places (id) on delete cascade,
  title_override text,
  description_override text,
  noindex boolean not null default false,
  featured_review_id uuid references reviews (id) on delete set null,
  updated_at timestamptz not null default now()
);

create trigger seo_metadata_updated_at before update on seo_metadata
  for each row execute function set_updated_at();

create table redirects (
  from_path text primary key,
  to_path text not null,
  status_code integer not null default 308 check (status_code in (301, 302, 307, 308)),
  created_at timestamptz not null default now()
);

create table app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into app_settings (key, value) values
  ('featured_review', '{"minUpvotes": 101, "minRatio": 0.80, "requireModerationApproval": true}'::jsonb)
on conflict (key) do nothing;

create index reviews_featured_rank_idx
  on reviews (place_id, upvote_count desc, downvote_count asc)
  where status = 'published';

create index reviews_published_place_idx
  on reviews (place_id, published_at desc)
  where status = 'published';
