-- Accounts can be identified by Clerk. Existing rows are linked on first Clerk sign-in.
alter table users add column clerk_user_id text unique;
alter table users drop constraint users_have_identity;
alter table users add constraint users_have_identity
  check (password_hash is not null or neon_auth_user_id is not null or clerk_user_id is not null);
