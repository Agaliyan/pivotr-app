begin;

create table if not exists public.job_posting_sources (
  posting_id text primary key,
  source_url text not null,
  source_name text not null,
  source_type text not null,
  employer text not null,
  original_title text not null,
  location text not null,
  posted_date_text text not null,
  access_status text not null,
  verification_status text not null,
  evidence text not null,
  extracted_skills text[] not null default '{}',
  dataset_version text not null,
  included_in_matching boolean not null default false,
  collected_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint job_posting_sources_https check (source_url ~ '^https://'),
  constraint job_posting_sources_skills check (cardinality(extracted_skills) > 0)
);

alter table public.local_tech_jobs
  add column if not exists profile_key text,
  add column if not exists role_family text,
  add column if not exists specialization text,
  add column if not exists seniority text,
  add column if not exists supporting_skills text[] not null default '{}',
  add column if not exists source_count integer not null default 1,
  add column if not exists source_posting_ids text[] not null default '{}',
  add column if not exists dataset_version text not null default 'synthetic-seed-v1',
  add column if not exists is_active boolean not null default true,
  add column if not exists is_synthetic boolean not null default true,
  add column if not exists updated_at timestamptz not null default timezone('utc', now());

alter table public.local_tech_jobs
  drop constraint if exists local_tech_jobs_source_count_positive,
  drop constraint if exists local_tech_jobs_seniority_valid;

alter table public.local_tech_jobs
  add constraint local_tech_jobs_source_count_positive check (source_count > 0),
  add constraint local_tech_jobs_seniority_valid check (
    seniority is null or seniority in ('intern', 'trainee', 'junior', 'mid', 'senior')
  );

create unique index if not exists pivotr_local_tech_jobs_profile_key_unique
  on public.local_tech_jobs (profile_key)
  where profile_key is not null;
create index if not exists pivotr_local_tech_jobs_active_dataset_idx
  on public.local_tech_jobs (is_active, dataset_version);
create index if not exists pivotr_local_tech_jobs_family_seniority_idx
  on public.local_tech_jobs (role_family, seniority)
  where is_active = true;
create index if not exists pivotr_job_sources_dataset_status_idx
  on public.job_posting_sources (dataset_version, verification_status);

drop trigger if exists job_posting_sources_set_updated_at on public.job_posting_sources;
create trigger job_posting_sources_set_updated_at
before update on public.job_posting_sources
for each row execute function public.pivotr_set_updated_at();

drop trigger if exists local_tech_jobs_set_updated_at on public.local_tech_jobs;
create trigger local_tech_jobs_set_updated_at
before update on public.local_tech_jobs
for each row execute function public.pivotr_set_updated_at();

alter table public.job_posting_sources enable row level security;
alter table public.local_tech_jobs enable row level security;

revoke all on public.job_posting_sources from anon, authenticated;
revoke all on public.local_tech_jobs from anon, authenticated;

drop function if exists public.match_jobs(public.vector, double precision, integer);

create function public.match_jobs(
  query_embedding public.vector,
  match_threshold double precision default 0.1,
  match_count integer default 12
)
returns table (
  job_id text,
  job_title text,
  industry_sector text,
  required_skills text[],
  raw_description text,
  similarity double precision,
  role_family text,
  specialization text,
  seniority text,
  supporting_skills text[],
  source_count integer,
  dataset_version text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    jobs.job_id,
    jobs.job_title,
    jobs.industry_sector,
    jobs.required_skills,
    jobs.raw_description,
    (1 - (jobs.vector OPERATOR(public.<=>) query_embedding))::double precision as similarity,
    jobs.role_family,
    jobs.specialization,
    jobs.seniority,
    jobs.supporting_skills,
    jobs.source_count,
    jobs.dataset_version
  from public.local_tech_jobs as jobs
  where jobs.is_active = true
    and jobs.vector is not null
    and 1 - (jobs.vector OPERATOR(public.<=>) query_embedding) >= match_threshold
  order by jobs.vector OPERATOR(public.<=>) query_embedding
  limit greatest(1, least(match_count, 50));
$$;

create or replace function public.activate_job_dataset(target_version text)
returns table (activated_count integer, deactivated_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_count integer;
  disabled_count integer;
begin
  select count(*)::integer
  into target_count
  from public.local_tech_jobs
  where dataset_version = target_version
    and vector is not null
    and is_synthetic = false;

  if target_count = 0 then
    raise exception 'Dataset version % has no embedded real role profiles.', target_version;
  end if;

  update public.local_tech_jobs
  set is_active = false
  where is_active = true
    and dataset_version <> target_version;
  get diagnostics disabled_count = row_count;

  update public.local_tech_jobs
  set is_active = true
  where dataset_version = target_version
    and is_synthetic = false;

  return query select target_count, disabled_count;
end;
$$;

revoke all on function public.match_jobs(public.vector, double precision, integer)
  from public;
grant execute on function public.match_jobs(public.vector, double precision, integer)
  to anon, authenticated, service_role;
revoke all on function public.activate_job_dataset(text) from public;
grant execute on function public.activate_job_dataset(text) to service_role;

commit;
