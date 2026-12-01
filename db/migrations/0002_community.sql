create table reviews (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references places (id) on delete cascade,
  author_id uuid not null references users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  title text not null check (char_length(title) between 3 and 160),
  body text not null check (char_length(body) between 20 and 5000),
  experience_date date not null,
  relationship text not null check (char_length(relationship) between 2 and 60),
  status text not null default 'pending'
    check (status in ('pending', 'published', 'removed')),
  moderation_note text,
  moderation_approved_by uuid references users (id) on delete set null,
  moderation_approved_at timestamptz,
  featured_approved boolean not null default false,
  featured_approved_by uuid references users (id) on delete set null,
  featured_approved_at timestamptz,
  upvote_count integer not null default 0 check (upvote_count >= 0),
  downvote_count integer not null default 0 check (downvote_count >= 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index reviews_place_status_idx on reviews (place_id, status, published_at desc);
create index reviews_author_idx on reviews (author_id);
create index reviews_status_idx on reviews (status);
create index reviews_featured_idx
  on reviews (place_id) where featured_approved and status = 'published';

-- One active review per person per place keeps ratings meaningful.
create unique index reviews_one_active_per_user_place_idx
  on reviews (place_id, author_id)
  where status in ('pending', 'published');


create trigger reviews_updated_at before update on reviews
  for each row execute function set_updated_at();

create table review_revisions (
  id bigserial primary key,
  review_id uuid not null references reviews (id) on delete cascade,
  title text not null,
  body text not null,
  rating smallint not null,
  edited_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index review_revisions_review_idx on review_revisions (review_id, created_at desc);

create table review_votes (
  review_id uuid not null references reviews (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  direction smallint not null check (direction in (-1, 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

create index review_votes_user_idx on review_votes (user_id);

create trigger review_votes_updated_at before update on review_votes
  for each row execute function set_updated_at();

create or replace function reject_self_vote() returns trigger
language plpgsql as $$
begin
  if exists (
    select 1 from reviews where id = new.review_id and author_id = new.user_id
  ) then
    raise exception 'Self-voting is not allowed' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger review_votes_no_self before insert or update on review_votes
  for each row execute function reject_self_vote();

create or replace function refresh_review_vote_counts() returns trigger
language plpgsql as $$
declare
  target uuid := coalesce(new.review_id, old.review_id);
begin
  update reviews
     set upvote_count = (select count(*) from review_votes where review_id = target and direction = 1),
         downvote_count = (select count(*) from review_votes where review_id = target and direction = -1)
   where id = target;
  return null;
end;
$$;

create trigger review_votes_refresh_counts
  after insert or update or delete on review_votes
  for each row execute function refresh_review_vote_counts();

create table review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references reviews (id) on delete cascade,
  reporter_user_id uuid references users (id) on delete set null,
  reason text not null check (reason in (
    'not-firsthand', 'personal-information', 'harassment', 'spam',
    'impersonation', 'coordinated-voting', 'other'
  )),
  details text check (details is null or char_length(details) <= 2000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolution_note text,
  resolved_by uuid references users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index review_reports_status_idx on review_reports (status, created_at);
create index review_reports_review_idx on review_reports (review_id);
create unique index review_reports_one_open_per_user_idx
  on review_reports (review_id, reporter_user_id)
  where status = 'open' and reporter_user_id is not null;

create table place_corrections (
  id uuid primary key default gen_random_uuid(),
  place_id uuid not null references places (id) on delete cascade,
  submitted_by uuid references users (id) on delete set null,
  field text not null check (field in ('name', 'address', 'website', 'category', 'location', 'closed')),
  suggested_value text,
  note text,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected')),
  reviewed_by uuid references users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index place_corrections_status_idx on place_corrections (status, created_at);

create table missing_place_requests (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid references users (id) on delete set null,
  name text not null check (char_length(name) between 1 and 200),
  category_id text not null references categories (id),
  location geography (point, 4326) not null,
  longitude double precision not null check (longitude between -180 and 180),
  latitude double precision not null check (latitude between -90 and 90),
  address text,
  website text check (website is null or website ~ '^https?://'),
  note text,
  status text not null default 'open' check (status in ('open', 'accepted', 'rejected', 'duplicate')),
  duplicate_of_place_id uuid references places (id) on delete set null,
  reviewed_by uuid references users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index missing_place_requests_status_idx on missing_place_requests (status, created_at);
create index missing_place_requests_location_idx on missing_place_requests using gist (location);

create table moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references users (id) on delete cascade,
  target_type text not null check (target_type in ('review', 'report', 'place', 'missing-place')),
  target_id uuid not null,
  action text not null check (action in (
    'approve-review', 'remove-review', 'restore-review', 'approve-featured',
    'revoke-featured', 'resolve-report', 'dismiss-report', 'accept-place',
    'reject-place', 'mark-duplicate'
  )),
  reason text not null,
  notes text,
  created_at timestamptz not null default now()
);

create index moderation_actions_target_idx on moderation_actions (target_type, target_id);
create index moderation_actions_created_idx on moderation_actions (created_at desc);
