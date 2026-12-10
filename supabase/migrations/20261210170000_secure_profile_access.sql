-- NUVYRA shared accounts: one assigned profile per member, Deepu admin read access.
-- Apply this migration before enabling VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.

create table if not exists public.app_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'member')) default 'member',
  created_at timestamptz not null default now()
);

create table if not exists public.app_profiles (
  id text primary key check (id ~ '^[a-z0-9][a-z0-9_-]{1,47}$'),
  display_name text not null check (length(trim(display_name)) between 1 and 64),
  owner_email text unique,
  owner_user_id uuid unique references auth.users(id) on delete set null,
  cloud_sync_consent_at timestamptz,
  admin_progress_consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.profile_state (
  profile_id text primary key references public.app_profiles(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.profile_details (
  profile_id text primary key references public.app_profiles(id) on delete cascade,
  details jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_profiles (id, display_name)
values ('deepu', 'Deepu'), ('amrutha', 'Amrutha')
on conflict (id) do nothing;

create or replace function public.nuvyra_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_roles r
    where r.user_id = (select auth.uid()) and r.role = 'admin'
  );
$$;

create or replace function public.nuvyra_owns_profile(p_profile_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_profiles p
    where p.id = p_profile_id and p.owner_user_id = (select auth.uid())
  );
$$;

create or replace function public.nuvyra_admin_can_view_progress(p_profile_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_profiles p
    where p.id = p_profile_id
      and p.cloud_sync_consent_at is not null
      and p.admin_progress_consent_at is not null
      and exists (
        select 1 from public.app_roles r
        where r.user_id = (select auth.uid()) and r.role = 'admin'
      )
  );
$$;

create or replace function public.nuvyra_can_sync_profile(p_profile_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.app_profiles p
    where p.id = p_profile_id
      and p.owner_user_id = (select auth.uid())
      and p.cloud_sync_consent_at is not null
  );
$$;

create or replace function public.nuvyra_set_cloud_sync_consent(
  p_profile_id text,
  p_consent boolean
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare consent_time timestamptz;
begin
  if not public.nuvyra_owns_profile(p_profile_id) then
    raise exception 'Profile access denied' using errcode = '42501';
  end if;
  consent_time := case when p_consent then now() else null end;
  update public.app_profiles set cloud_sync_consent_at = consent_time where id = p_profile_id;
  if not p_consent then
    update public.app_profiles set admin_progress_consent_at = null where id = p_profile_id;
  end if;
  return consent_time;
end;
$$;

create or replace function public.nuvyra_set_admin_progress_consent(
  p_profile_id text,
  p_consent boolean
)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  consent_time timestamptz;
begin
  if not public.nuvyra_owns_profile(p_profile_id) then
    raise exception 'Profile access denied' using errcode = '42501';
  end if;
  if p_consent and not public.nuvyra_can_sync_profile(p_profile_id) then
    raise exception 'Enable cloud sync before allowing admin access' using errcode = '42501';
  end if;
  consent_time := case when p_consent then now() else null end;
  update public.app_profiles
  set admin_progress_consent_at = consent_time
  where id = p_profile_id;
  return consent_time;
end;
$$;

create or replace function public.nuvyra_admin_create_profile(
  p_profile_id text,
  p_display_name text,
  p_owner_email text,
  p_details jsonb default '{}'::jsonb
)
returns public.app_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.app_profiles;
  matched_user uuid;
begin
  if not public.nuvyra_is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_owner_email is not null then
    select u.id into matched_user from auth.users u
      where lower(u.email) = lower(trim(p_owner_email)) limit 1;
  end if;
  insert into public.app_profiles (id, display_name, owner_email, owner_user_id)
  values (lower(trim(p_profile_id)), trim(p_display_name), lower(trim(p_owner_email)), matched_user)
  returning * into result;
  if matched_user is not null then
    insert into public.app_roles (user_id, role) values (matched_user, 'member')
      on conflict (user_id) do nothing;
  end if;
  insert into public.profile_details (profile_id, details)
  values (result.id, coalesce(p_details, '{}'::jsonb));
  return result;
end;
$$;

create or replace function public.nuvyra_admin_assign_profile(
  p_profile_id text,
  p_owner_email text
)
returns public.app_profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  result public.app_profiles;
  matched_user uuid;
begin
  if not public.nuvyra_is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  select u.id into matched_user from auth.users u
    where lower(u.email) = lower(trim(p_owner_email)) limit 1;
  if exists (
    select 1 from public.app_profiles p
    where p.id = p_profile_id
      and p.owner_user_id is not null
      and p.owner_user_id is distinct from matched_user
  ) then
    raise exception 'Profiles with an existing account cannot be reassigned. Create a new profile instead.' using errcode = '42501';
  end if;
  update public.app_profiles p
  set owner_email = lower(trim(p_owner_email)), owner_user_id = matched_user,
      admin_progress_consent_at = null
  where p.id = p_profile_id
  returning * into result;
  if result.id is null then
    raise exception 'Profile not found' using errcode = 'P0002';
  end if;
  if matched_user is not null then
    insert into public.app_roles (user_id, role) values (matched_user, 'member')
      on conflict (user_id) do nothing;
  end if;
  return result;
end;
$$;

create or replace function public.nuvyra_attach_profile_on_signup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null then
    update public.app_profiles
    set owner_user_id = new.id
    where owner_user_id is null and lower(owner_email) = lower(new.email);
    insert into public.app_roles (user_id, role)
    values (
      new.id,
      case when exists (
        select 1 from public.app_profiles p
        where p.id = 'deepu' and p.owner_user_id = new.id
      ) then 'admin' else 'member' end
    ) on conflict (user_id) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists nuvyra_attach_profile_on_signup on auth.users;
create trigger nuvyra_attach_profile_on_signup
after insert on auth.users
for each row execute function public.nuvyra_attach_profile_on_signup();

alter table public.app_roles enable row level security;
alter table public.app_profiles enable row level security;
alter table public.profile_state enable row level security;
alter table public.profile_details enable row level security;

create policy "roles readable by self or admin" on public.app_roles
for select to authenticated
using (user_id = (select auth.uid()) or (select public.nuvyra_is_admin()));

create policy "profiles readable by owner or admin" on public.app_profiles
for select to authenticated
using (owner_user_id = (select auth.uid()) or (select public.nuvyra_is_admin()));

create policy "owners may update their profile consent" on public.app_profiles
for update to authenticated
using (owner_user_id = (select auth.uid()))
with check (owner_user_id = (select auth.uid()));

create policy "state readable by owner or consented admin" on public.profile_state
for select to authenticated
using (
  (select public.nuvyra_can_sync_profile(profile_id))
  or (select public.nuvyra_admin_can_view_progress(profile_id))
);

create policy "owners may create their state" on public.profile_state
for insert to authenticated
with check ((select public.nuvyra_can_sync_profile(profile_id)));

create policy "owners may update their state" on public.profile_state
for update to authenticated
using ((select public.nuvyra_can_sync_profile(profile_id)))
with check ((select public.nuvyra_can_sync_profile(profile_id)));

create policy "owners may delete their state" on public.profile_state
for delete to authenticated
using ((select public.nuvyra_can_sync_profile(profile_id)));

create policy "profile details readable by owner or consented admin" on public.profile_details
for select to authenticated
using (
  (select public.nuvyra_can_sync_profile(profile_id))
  or (select public.nuvyra_admin_can_view_progress(profile_id))
);

create policy "owners may create their profile details" on public.profile_details
for insert to authenticated
with check ((select public.nuvyra_can_sync_profile(profile_id)));

create policy "owners may update their profile details" on public.profile_details
for update to authenticated
using ((select public.nuvyra_can_sync_profile(profile_id)))
with check ((select public.nuvyra_can_sync_profile(profile_id)));

revoke all on public.app_roles from anon, authenticated;
revoke all on public.app_profiles from anon, authenticated;
revoke all on public.profile_state from anon, authenticated;
revoke all on public.profile_details from anon, authenticated;
grant select on public.app_roles to authenticated;
grant select on public.app_profiles to authenticated;
grant select, insert, update, delete on public.profile_state to authenticated;
grant select, insert, update on public.profile_details to authenticated;

revoke all on function public.nuvyra_is_admin() from public, anon;
revoke all on function public.nuvyra_owns_profile(text) from public, anon;
revoke all on function public.nuvyra_admin_can_view_progress(text) from public, anon;
revoke all on function public.nuvyra_can_sync_profile(text) from public, anon;
revoke all on function public.nuvyra_set_cloud_sync_consent(text, boolean) from public, anon;
revoke all on function public.nuvyra_set_admin_progress_consent(text, boolean) from public, anon;
revoke all on function public.nuvyra_admin_create_profile(text, text, text, jsonb) from public, anon;
revoke all on function public.nuvyra_admin_assign_profile(text, text) from public, anon;
grant execute on function public.nuvyra_is_admin() to authenticated;
grant execute on function public.nuvyra_owns_profile(text) to authenticated;
grant execute on function public.nuvyra_admin_can_view_progress(text) to authenticated;
grant execute on function public.nuvyra_can_sync_profile(text) to authenticated;
grant execute on function public.nuvyra_set_cloud_sync_consent(text, boolean) to authenticated;
grant execute on function public.nuvyra_set_admin_progress_consent(text, boolean) to authenticated;
grant execute on function public.nuvyra_admin_create_profile(text, text, text, jsonb) to authenticated;
grant execute on function public.nuvyra_admin_assign_profile(text, text) to authenticated;

comment on table public.app_profiles is 'Profile directory. Admin can view metadata; profile owners control admin progress consent.';
comment on table public.profile_state is 'Device-synced nutrition and progress data; admin reads only after profile owner consent.';
comment on table public.profile_details is 'Profile measurements, goals and health notes; admin reads only after profile owner consent.';
