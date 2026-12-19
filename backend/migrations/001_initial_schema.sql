-- TAILOR — Initial Supabase PostgreSQL Schema (Migration 001)
-- Covers: users, career_profiles, education, experience, projects, skills,
--         certifications, achievements, resumes, jobs, job_analyses,
--         applications, interview_sessions, interview_answers
-- Security: Strict Row-Level Security (RLS) on every table and private Storage bucket.

create extension if not exists "pgcrypto";

-- ============================================================================
-- Helper functions & triggers
-- ============================================================================

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ============================================================================
-- 1. users (application profile mirroring auth.users)
-- ============================================================================

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  country text,
  language text not null default 'en',
  career_level text check (
    career_level in ('Fresher', 'Working Professional', 'Career Switcher', 'Experienced')
  ),
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.users enable row level security;

create policy "users_select_own"
  on public.users for select
  using (auth.uid() = id);

create policy "users_insert_own"
  on public.users for insert
  with check (auth.uid() = id);

create policy "users_update_own"
  on public.users for update
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "users_delete_own"
  on public.users for delete
  using (auth.uid() = id);

create trigger users_set_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 2. career_profiles (Master Career Profile header & preferences — 1 per user)
-- ============================================================================

create table if not exists public.career_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.users(id) on delete cascade,
  full_name text,
  headline text,
  email text,
  phone text,
  location text,
  linkedin_url text,
  github_url text,
  portfolio_url text,
  summary text,
  target_roles text[] not null default '{}',
  preferred_locations text[] not null default '{}',
  work_authorization text,
  availability text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

alter table public.career_profiles enable row level security;

create policy "career_profiles_select_own"
  on public.career_profiles for select
  using (auth.uid() = user_id);

create policy "career_profiles_insert_own"
  on public.career_profiles for insert
  with check (auth.uid() = user_id);

create policy "career_profiles_update_own"
  on public.career_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "career_profiles_delete_own"
  on public.career_profiles for delete
  using (auth.uid() = user_id);

create trigger career_profiles_set_updated_at
  before update on public.career_profiles
  for each row execute function public.set_updated_at();

-- Auto-create public.users and public.career_profiles when a user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do nothing;

  insert into public.career_profiles (user_id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    coalesce(new.email, '')
  )
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 3. education
-- ============================================================================

create table if not exists public.education (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  institution text not null,
  degree text not null,
  field_of_study text,
  location text,
  start_date text,
  end_date text,
  is_current boolean not null default false,
  grade text,
  highlights text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_education_user_id on public.education(user_id);

alter table public.education enable row level security;

create policy "education_select_own" on public.education for select using (auth.uid() = user_id);
create policy "education_insert_own" on public.education for insert with check (auth.uid() = user_id);
create policy "education_update_own" on public.education for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "education_delete_own" on public.education for delete using (auth.uid() = user_id);

create trigger education_set_updated_at
  before update on public.education
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 4. experience
-- ============================================================================

create table if not exists public.experience (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company text not null,
  title text not null,
  employment_type text,
  location text,
  start_date text,
  end_date text,
  is_current boolean not null default false,
  bullets text[] not null default '{}',
  skills_used text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_experience_user_id on public.experience(user_id);

alter table public.experience enable row level security;

create policy "experience_select_own" on public.experience for select using (auth.uid() = user_id);
create policy "experience_insert_own" on public.experience for insert with check (auth.uid() = user_id);
create policy "experience_update_own" on public.experience for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "experience_delete_own" on public.experience for delete using (auth.uid() = user_id);

create trigger experience_set_updated_at
  before update on public.experience
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 5. projects
-- ============================================================================

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  role text,
  description text,
  url text,
  repo_url text,
  start_date text,
  end_date text,
  technologies text[] not null default '{}',
  bullets text[] not null default '{}',
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_projects_user_id on public.projects(user_id);

alter table public.projects enable row level security;

create policy "projects_select_own" on public.projects for select using (auth.uid() = user_id);
create policy "projects_insert_own" on public.projects for insert with check (auth.uid() = user_id);
create policy "projects_update_own" on public.projects for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "projects_delete_own" on public.projects for delete using (auth.uid() = user_id);

create trigger projects_set_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 6. skills
-- ============================================================================

create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  category text not null default 'technical' check (category in ('technical', 'soft', 'tool', 'language')),
  proficiency text check (proficiency in ('beginner', 'intermediate', 'advanced', 'expert')),
  years_experience numeric(4, 1),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (user_id, name, category)
);

create index if not exists idx_skills_user_id on public.skills(user_id);

alter table public.skills enable row level security;

create policy "skills_select_own" on public.skills for select using (auth.uid() = user_id);
create policy "skills_insert_own" on public.skills for insert with check (auth.uid() = user_id);
create policy "skills_update_own" on public.skills for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "skills_delete_own" on public.skills for delete using (auth.uid() = user_id);

create trigger skills_set_updated_at
  before update on public.skills
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 7. certifications
-- ============================================================================

create table if not exists public.certifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  name text not null,
  issuer text,
  issue_date text,
  expiry_date text,
  credential_id text,
  credential_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_certifications_user_id on public.certifications(user_id);

alter table public.certifications enable row level security;

create policy "certifications_select_own" on public.certifications for select using (auth.uid() = user_id);
create policy "certifications_insert_own" on public.certifications for insert with check (auth.uid() = user_id);
create policy "certifications_update_own" on public.certifications for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "certifications_delete_own" on public.certifications for delete using (auth.uid() = user_id);

create trigger certifications_set_updated_at
  before update on public.certifications
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 8. achievements
-- ============================================================================

create table if not exists public.achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  issuer text,
  date text,
  description text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_achievements_user_id on public.achievements(user_id);

alter table public.achievements enable row level security;

create policy "achievements_select_own" on public.achievements for select using (auth.uid() = user_id);
create policy "achievements_insert_own" on public.achievements for insert with check (auth.uid() = user_id);
create policy "achievements_update_own" on public.achievements for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "achievements_delete_own" on public.achievements for delete using (auth.uid() = user_id);

create trigger achievements_set_updated_at
  before update on public.achievements
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 9. resumes (uploaded originals + parsed drafts + tailored versions)
-- ============================================================================

create table if not exists public.resumes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  kind text not null default 'uploaded' check (kind in ('uploaded', 'tailored')),
  title text not null,
  file_name text,
  mime_type text,
  storage_path text,
  file_size_bytes integer,
  raw_text text,
  parsed_data jsonb,
  uncertain_fields jsonb not null default '[]'::jsonb,
  status text not null default 'pending_review' check (
    status in ('uploading', 'parsed', 'pending_review', 'approved', 'failed')
  ),
  error_message text,
  approved_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_resumes_user_id on public.resumes(user_id);

alter table public.resumes enable row level security;

create policy "resumes_select_own" on public.resumes for select using (auth.uid() = user_id);
create policy "resumes_insert_own" on public.resumes for insert with check (auth.uid() = user_id);
create policy "resumes_update_own" on public.resumes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "resumes_delete_own" on public.resumes for delete using (auth.uid() = user_id);

create trigger resumes_set_updated_at
  before update on public.resumes
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 10. jobs
-- ============================================================================

create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company text,
  title text not null,
  location text,
  source_url text,
  raw_description text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_jobs_user_id on public.jobs(user_id);

alter table public.jobs enable row level security;

create policy "jobs_select_own" on public.jobs for select using (auth.uid() = user_id);
create policy "jobs_insert_own" on public.jobs for insert with check (auth.uid() = user_id);
create policy "jobs_update_own" on public.jobs for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "jobs_delete_own" on public.jobs for delete using (auth.uid() = user_id);

create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 11. job_analyses
-- ============================================================================

create table if not exists public.job_analyses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  job_id uuid not null references public.jobs(id) on delete cascade,
  seniority text,
  responsibilities text[] not null default '{}',
  mandatory_skills text[] not null default '{}',
  preferred_skills text[] not null default '{}',
  requirements text[] not null default '{}',
  keywords text[] not null default '{}',
  interview_topics text[] not null default '{}',
  ats_analysis jsonb,
  missing_requirements jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_job_analyses_user_id on public.job_analyses(user_id);
create index if not exists idx_job_analyses_job_id on public.job_analyses(job_id);

alter table public.job_analyses enable row level security;

create policy "job_analyses_select_own" on public.job_analyses for select using (auth.uid() = user_id);
create policy "job_analyses_insert_own" on public.job_analyses for insert with check (auth.uid() = user_id);
create policy "job_analyses_update_own" on public.job_analyses for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "job_analyses_delete_own" on public.job_analyses for delete using (auth.uid() = user_id);

create trigger job_analyses_set_updated_at
  before update on public.job_analyses
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 12. applications
-- ============================================================================

create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  resume_id uuid references public.resumes(id) on delete set null,
  company text not null,
  job_title text not null,
  status text not null default 'Saved' check (
    status in ('Saved', 'Applied', 'Assessment', 'Interview', 'Offer', 'Rejected', 'Withdrawn')
  ),
  applied_date date,
  follow_up_date date,
  interview_rounds jsonb not null default '[]'::jsonb,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_applications_user_id on public.applications(user_id);
create index if not exists idx_applications_status on public.applications(user_id, status);

alter table public.applications enable row level security;

create policy "applications_select_own" on public.applications for select using (auth.uid() = user_id);
create policy "applications_insert_own" on public.applications for insert with check (auth.uid() = user_id);
create policy "applications_update_own" on public.applications for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "applications_delete_own" on public.applications for delete using (auth.uid() = user_id);

create trigger applications_set_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 13. interview_sessions
-- ============================================================================

create table if not exists public.interview_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  mode text not null check (mode in ('technical', 'behavioral', 'mock')),
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  title text not null,
  questions jsonb not null default '[]'::jsonb,
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_interview_sessions_user_id on public.interview_sessions(user_id);

alter table public.interview_sessions enable row level security;

create policy "interview_sessions_select_own" on public.interview_sessions for select using (auth.uid() = user_id);
create policy "interview_sessions_insert_own" on public.interview_sessions for insert with check (auth.uid() = user_id);
create policy "interview_sessions_update_own" on public.interview_sessions for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "interview_sessions_delete_own" on public.interview_sessions for delete using (auth.uid() = user_id);

create trigger interview_sessions_set_updated_at
  before update on public.interview_sessions
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 14. interview_answers (PRD Section 3 companion table)
-- ============================================================================

create table if not exists public.interview_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  session_id uuid not null references public.interview_sessions(id) on delete cascade,
  question_index integer not null,
  question_text text not null,
  answer_text text not null,
  feedback jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_interview_answers_user_id on public.interview_answers(user_id);
create index if not exists idx_interview_answers_session_id on public.interview_answers(session_id);

alter table public.interview_answers enable row level security;

create policy "interview_answers_select_own" on public.interview_answers for select using (auth.uid() = user_id);
create policy "interview_answers_insert_own" on public.interview_answers for insert with check (auth.uid() = user_id);
create policy "interview_answers_update_own" on public.interview_answers for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "interview_answers_delete_own" on public.interview_answers for delete using (auth.uid() = user_id);

-- ============================================================================
-- Storage bucket: resumes (private, per-user folder isolation)
-- ============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'resumes',
  'resumes',
  false,
  10485760,
  array[
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ]
)
on conflict (id) do nothing;

create policy "resumes_storage_select_own"
  on storage.objects for select
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "resumes_storage_insert_own"
  on storage.objects for insert
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "resumes_storage_update_own"
  on storage.objects for update
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "resumes_storage_delete_own"
  on storage.objects for delete
  using (bucket_id = 'resumes' and (storage.foldername(name))[1] = auth.uid()::text);

-- ============================================================================
-- Schema & Table Grants (prevent "permission denied for table ..." on fresh DBs)
-- Note: Strict RLS policies above remain enforced on every table.
-- ============================================================================

grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to authenticated, service_role;
grant all on all sequences in schema public to authenticated, service_role;

alter default privileges in schema public
  grant all on tables to authenticated, service_role;

alter default privileges in schema public
  grant all on sequences to authenticated, service_role;
