begin;

create extension if not exists pgcrypto with schema extensions;

create or replace function public.pivotr_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade
);

alter table public.profiles
  add column if not exists display_name text,
  add column if not exists consent_version text,
  add column if not exists consent_accepted_at timestamptz,
  add column if not exists created_at timestamptz,
  add column if not exists updated_at timestamptz;

update public.profiles
set
  display_name = coalesce(display_name, ''),
  created_at = coalesce(created_at, timezone('utc', now())),
  updated_at = coalesce(updated_at, timezone('utc', now()));

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'full_name'
  ) then
    execute $sql$
      update public.profiles
      set display_name = coalesce(nullif(display_name, ''), full_name, '')
    $sql$;
  end if;
end;
$$;

alter table public.profiles
  alter column display_name set default '',
  alter column display_name set not null,
  alter column created_at set default timezone('utc', now()),
  alter column created_at set not null,
  alter column updated_at set default timezone('utc', now()),
  alter column updated_at set not null;

alter table public.profiles
  drop constraint if exists profiles_display_name_length,
  drop constraint if exists profiles_consent_pair;

alter table public.profiles
  add constraint profiles_display_name_length
    check (char_length(display_name) <= 120),
  add constraint profiles_consent_pair check (
    (consent_version is null and consent_accepted_at is null)
    or (consent_version is not null and consent_accepted_at is not null)
  );

create table if not exists public.career_analyses (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  user_bio text not null,
  extracted_skills jsonb not null default '[]'::jsonb,
  matched_roles jsonb not null default '[]'::jsonb,
  pipeline_version text not null,
  request_hash text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint career_analyses_user_bio_length check (
    char_length(user_bio) between 1 and 20000
  ),
  constraint career_analyses_extracted_skills_array check (
    jsonb_typeof(extracted_skills) = 'array'
  ),
  constraint career_analyses_matched_roles_array check (
    jsonb_typeof(matched_roles) = 'array'
  ),
  constraint career_analyses_user_hash_unique unique (user_id, request_hash)
);

do $$
begin
  if to_regclass('public.career_maps') is not null
    and exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'career_maps'
        and column_name = 'graph_data'
    )
    and not exists (
      select 1
      from information_schema.columns
      where table_schema = 'public'
        and table_name = 'career_maps'
        and column_name = 'analysis_id'
    ) then
      if to_regclass('public.career_maps_legacy_20260821') is not null then
        raise exception
          'Legacy archive public.career_maps_legacy_20260821 already exists. Resolve it before rerunning this migration.';
      end if;

      alter table public.career_maps
        rename to career_maps_legacy_20260821;

      alter table public.career_maps_legacy_20260821
        enable row level security;

      revoke all on public.career_maps_legacy_20260821
        from anon, authenticated;
  end if;
end;
$$;

create table if not exists public.career_maps (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  analysis_id uuid not null references public.career_analyses(id) on delete cascade,
  selected_role jsonb not null,
  analysis_snapshot jsonb not null,
  nodes jsonb not null default '[]'::jsonb,
  edges jsonb not null default '[]'::jsonb,
  prompt_version text not null,
  request_hash text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint career_maps_selected_role_object check (
    jsonb_typeof(selected_role) = 'object'
  ),
  constraint career_maps_analysis_snapshot_object check (
    jsonb_typeof(analysis_snapshot) = 'object'
  ),
  constraint career_maps_nodes_array check (jsonb_typeof(nodes) = 'array'),
  constraint career_maps_edges_array check (jsonb_typeof(edges) = 'array'),
  constraint career_maps_user_hash_unique unique (user_id, request_hash)
);

create table if not exists public.roadmap_steps (
  id uuid primary key default extensions.gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  career_map_id uuid not null references public.career_maps(id) on delete cascade,
  gap_skill text not null,
  milestone_title text not null,
  milestone_description text not null,
  status text not null default 'not_started',
  notes text not null default '',
  sort_order integer not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint roadmap_steps_status check (
    status in ('not_started', 'in_progress', 'completed')
  ),
  constraint roadmap_steps_notes_length check (char_length(notes) <= 4000),
  constraint roadmap_steps_map_gap_unique unique (career_map_id, gap_skill)
);

alter table public.roadmap_steps
  drop constraint if exists roadmap_steps_career_map_id_fkey;

alter table public.roadmap_steps
  add constraint roadmap_steps_career_map_id_fkey
    foreign key (career_map_id)
    references public.career_maps(id)
    on delete cascade;

create table if not exists public.learning_resources (
  id uuid primary key default extensions.gen_random_uuid(),
  skill_key text not null,
  title text not null,
  provider text not null,
  url text not null,
  resource_type text not null default 'course',
  level text not null default 'beginner',
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint learning_resources_url_https check (url ~ '^https://'),
  constraint learning_resources_type check (
    resource_type in ('course', 'documentation', 'tutorial', 'project')
  ),
  constraint learning_resources_level check (
    level in ('beginner', 'intermediate', 'advanced', 'all')
  ),
  constraint learning_resources_skill_url_unique unique (skill_key, url)
);

create index if not exists pivotr_career_analyses_user_created_idx
  on public.career_analyses (user_id, created_at desc);
create index if not exists pivotr_career_maps_user_created_idx
  on public.career_maps (user_id, created_at desc);
create index if not exists pivotr_career_maps_analysis_idx
  on public.career_maps (analysis_id);
create index if not exists pivotr_roadmap_steps_map_order_idx
  on public.roadmap_steps (career_map_id, sort_order);
create index if not exists pivotr_roadmap_steps_user_status_idx
  on public.roadmap_steps (user_id, status);
create index if not exists pivotr_learning_resources_skill_active_idx
  on public.learning_resources (lower(skill_key), is_active);

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.pivotr_set_updated_at();

drop trigger if exists career_analyses_set_updated_at on public.career_analyses;
create trigger career_analyses_set_updated_at
before update on public.career_analyses
for each row execute function public.pivotr_set_updated_at();

drop trigger if exists career_maps_set_updated_at on public.career_maps;
create trigger career_maps_set_updated_at
before update on public.career_maps
for each row execute function public.pivotr_set_updated_at();

drop trigger if exists roadmap_steps_set_updated_at on public.roadmap_steps;
create trigger roadmap_steps_set_updated_at
before update on public.roadmap_steps
for each row execute function public.pivotr_set_updated_at();

drop trigger if exists learning_resources_set_updated_at on public.learning_resources;
create trigger learning_resources_set_updated_at
before update on public.learning_resources
for each row execute function public.pivotr_set_updated_at();

create or replace function public.pivotr_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 120)
  )
  on conflict (id) do update
  set display_name = case
    when coalesce(public.profiles.display_name, '') = ''
      then excluded.display_name
    else public.profiles.display_name
  end;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_pivotr on auth.users;
drop trigger if exists zz_pivotr_profile_sync on auth.users;
create trigger zz_pivotr_profile_sync
after insert on auth.users
for each row execute function public.pivotr_handle_new_user();

alter table public.profiles enable row level security;
alter table public.career_analyses enable row level security;
alter table public.career_maps enable row level security;
alter table public.roadmap_steps enable row level security;
alter table public.learning_resources enable row level security;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'profiles'
  loop
    execute format(
      'drop policy if exists %I on public.profiles',
      existing_policy.policyname
    );
  end loop;
end;
$$;

drop policy if exists "Users can read their own profile" on public.profiles;
drop policy if exists "Users can create their own profile" on public.profiles;
drop policy if exists "Users can update their own profile" on public.profiles;
drop policy if exists "Users can delete their own profile" on public.profiles;
drop policy if exists "Users can read their own analyses" on public.career_analyses;
drop policy if exists "Users can create their own analyses" on public.career_analyses;
drop policy if exists "Users can update their own analyses" on public.career_analyses;
drop policy if exists "Users can delete their own analyses" on public.career_analyses;
drop policy if exists "Users can read their own career maps" on public.career_maps;
drop policy if exists "Users can create their own career maps" on public.career_maps;
drop policy if exists "Users can update their own career maps" on public.career_maps;
drop policy if exists "Users can delete their own career maps" on public.career_maps;
drop policy if exists "Users can read their own roadmap steps" on public.roadmap_steps;
drop policy if exists "Users can create their own roadmap steps" on public.roadmap_steps;
drop policy if exists "Users can update their own roadmap steps" on public.roadmap_steps;
drop policy if exists "Users can delete their own roadmap steps" on public.roadmap_steps;
drop policy if exists "Active learning resources are readable" on public.learning_resources;

create policy "Users can read their own profile"
on public.profiles for select
to authenticated
using ((select auth.uid()) = id);

create policy "Users can create their own profile"
on public.profiles for insert
to authenticated
with check ((select auth.uid()) = id);

create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create policy "Users can delete their own profile"
on public.profiles for delete
to authenticated
using ((select auth.uid()) = id);

create policy "Users can read their own analyses"
on public.career_analyses for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own analyses"
on public.career_analyses for insert
to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can update their own analyses"
on public.career_analyses for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their own analyses"
on public.career_analyses for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read their own career maps"
on public.career_maps for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own career maps"
on public.career_maps for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.career_analyses
    where career_analyses.id = analysis_id
      and career_analyses.user_id = (select auth.uid())
  )
);

create policy "Users can update their own career maps"
on public.career_maps for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their own career maps"
on public.career_maps for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can read their own roadmap steps"
on public.roadmap_steps for select
to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can create their own roadmap steps"
on public.roadmap_steps for insert
to authenticated
with check (
  (select auth.uid()) = user_id
  and exists (
    select 1
    from public.career_maps
    where career_maps.id = career_map_id
      and career_maps.user_id = (select auth.uid())
  )
);

create policy "Users can update their own roadmap steps"
on public.roadmap_steps for update
to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

create policy "Users can delete their own roadmap steps"
on public.roadmap_steps for delete
to authenticated
using ((select auth.uid()) = user_id);

create policy "Active learning resources are readable"
on public.learning_resources for select
to anon, authenticated
using (is_active = true);

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.career_analyses to authenticated;
grant select, insert, update, delete on public.career_maps to authenticated;
grant select, insert, update, delete on public.roadmap_steps to authenticated;
grant select on public.learning_resources to anon, authenticated;
revoke all on public.profiles from anon;

commit;
