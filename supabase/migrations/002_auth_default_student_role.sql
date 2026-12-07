-- SIMPO V2
-- Automatically initialise new authenticated users.
-- Existing account records and roles are preserved.

begin;

create or replace function public.simpo_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin

    -- Create the user's profile if it does not already exist.
    insert into public.simpo_profiles (
        user_id,
        display_name,
        username
    )
    select
        new.id,
        nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
        nullif(trim(new.raw_user_meta_data ->> 'username'), '')
    where not exists (
        select 1
        from public.simpo_profiles
        where user_id = new.id
    );

    -- Every ordinary new registration starts as a Student.
    -- Existing roles are never overwritten.
    insert into public.simpo_user_roles (
        user_id,
        role
    )
    select
        new.id,
        'student'
    where not exists (
        select 1
        from public.simpo_user_roles
        where user_id = new.id
          and role = 'student'
    );

    return new;
end;
$$;

-- Attach the account initialisation trigger.
drop trigger if exists simpo_on_auth_user_created
on auth.users;

create trigger simpo_on_auth_user_created
after insert on auth.users
for each row
execute function public.simpo_handle_new_auth_user();

commit;
