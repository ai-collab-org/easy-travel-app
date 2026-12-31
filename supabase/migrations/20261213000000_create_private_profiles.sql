create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text check (char_length(first_name) <= 100),
  middle_name text check (char_length(middle_name) <= 100),
  last_name text check (char_length(last_name) <= 100),
  full_name text check (char_length(full_name) <= 300),
  gender text check (gender in ('Male', 'Female', 'Other')),
  date_of_birth date,
  address text check (char_length(address) <= 500),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;

create policy "Users can read their own profile"
  on public.profiles
  for select
  to authenticated
  using ((select auth.uid()) = id);

create function public.profile_date_from_metadata(value text)
returns date
language plpgsql
immutable
strict
set search_path = ''
as $$
begin
  if value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    return null;
  end if;

  return value::date;
exception
  when invalid_datetime_format or datetime_field_overflow then
    return null;
end;
$$;

create function public.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  metadata jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  profile_first_name text := coalesce(
    nullif(pg_catalog.btrim(metadata ->> 'first_name'), ''),
    nullif(pg_catalog.btrim(metadata ->> 'given_name'), '')
  );
  profile_middle_name text := nullif(
    pg_catalog.btrim(metadata ->> 'middle_name'),
    ''
  );
  profile_last_name text := coalesce(
    nullif(pg_catalog.btrim(metadata ->> 'last_name'), ''),
    nullif(pg_catalog.btrim(metadata ->> 'family_name'), '')
  );
  profile_gender text := case
    when metadata ->> 'gender' in ('Male', 'Female', 'Other')
      then metadata ->> 'gender'
    else null
  end;
begin
  if new.raw_app_meta_data ->> 'provider' = 'email'
    and (profile_first_name is null or profile_last_name is null) then
    raise exception using
      errcode = '23514',
      message = 'Email registration requires first and last name.';
  end if;

  insert into public.profiles (
    id,
    first_name,
    middle_name,
    last_name,
    full_name,
    gender,
    date_of_birth,
    address
  )
  values (
    new.id,
    profile_first_name,
    profile_middle_name,
    profile_last_name,
    coalesce(
      nullif(pg_catalog.btrim(metadata ->> 'full_name'), ''),
      nullif(pg_catalog.btrim(metadata ->> 'name'), ''),
      nullif(
        pg_catalog.concat_ws(
          ' ',
          profile_first_name,
          profile_middle_name,
          profile_last_name
        ),
        ''
      )
    ),
    profile_gender,
    public.profile_date_from_metadata(metadata ->> 'date_of_birth'),
    nullif(pg_catalog.btrim(metadata ->> 'address'), '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.profile_date_from_metadata(text)
  from public, anon, authenticated;
revoke all on function public.create_profile_for_auth_user()
  from public, anon, authenticated;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_auth_user();

insert into public.profiles (
  id,
  first_name,
  middle_name,
  last_name,
  full_name,
  gender,
  date_of_birth,
  address
)
select
  users.id,
  coalesce(
    nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'first_name'), ''),
    nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'given_name'), '')
  ),
  nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'middle_name'), ''),
  coalesce(
    nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'last_name'), ''),
    nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'family_name'), '')
  ),
  coalesce(
    nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'full_name'), ''),
    nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'name'), ''),
    nullif(
      pg_catalog.concat_ws(
        ' ',
        coalesce(
          nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'first_name'), ''),
          nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'given_name'), '')
        ),
        nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'middle_name'), ''),
        coalesce(
          nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'last_name'), ''),
          nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'family_name'), '')
        )
      ),
      ''
    )
  ),
  case
    when users.raw_user_meta_data ->> 'gender' in ('Male', 'Female', 'Other')
      then users.raw_user_meta_data ->> 'gender'
    else null
  end,
  public.profile_date_from_metadata(
    users.raw_user_meta_data ->> 'date_of_birth'
  ),
  nullif(pg_catalog.btrim(users.raw_user_meta_data ->> 'address'), '')
from auth.users as users
on conflict (id) do nothing;
