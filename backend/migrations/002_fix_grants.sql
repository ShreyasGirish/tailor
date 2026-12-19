-- TAILOR — Fix Supabase schema/table/sequence grants (Migration 002)
-- Run this in the Supabase SQL Editor if authenticated requests hit:
--   "permission denied for table users / resumes / ..."
-- Note: RLS policies remain strictly enforced on every table.

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to authenticated, service_role;
grant all on all sequences in schema public to authenticated, service_role;

alter default privileges in schema public
  grant all on tables to authenticated, service_role;

alter default privileges in schema public
  grant all on sequences to authenticated, service_role;
