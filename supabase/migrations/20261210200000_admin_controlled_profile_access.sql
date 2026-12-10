-- Deepu admin controls account assignment and may review all assigned profile progress.
-- Members still read and write only the profile assigned to their authenticated account.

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
      and exists (
        select 1 from public.app_roles r
        where r.user_id = (select auth.uid()) and r.role = 'admin'
      )
  );
$$;

comment on function public.nuvyra_admin_can_view_progress(text)
is 'Allows the Deepu admin to read assigned profile details and progress; profile owners cannot grant access to other members.';
