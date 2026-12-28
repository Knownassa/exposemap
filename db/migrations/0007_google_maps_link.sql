-- A Google Maps share link given by a member. Only the link is stored.
alter table places add column google_maps_url text
  check (google_maps_url is null or google_maps_url ~ '^https://');
