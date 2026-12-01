alter table users
  alter column password_hash drop not null,
  add column neon_auth_user_id text unique,
  add constraint users_have_identity
    check (password_hash is not null or neon_auth_user_id is not null);
