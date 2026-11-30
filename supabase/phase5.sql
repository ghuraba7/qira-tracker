begin;
create table if not exists public.qira_cloud_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  value jsonb not null
);
alter table public.qira_cloud_state enable row level security;
revoke all on public.qira_cloud_state from public, anon, authenticated;

create or replace function public.qira_pull() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  result jsonb;
begin
  if actor is null then raise exception 'Login required' using errcode = '42501'; end if;
  select jsonb_build_object('revision', revision, 'value', value) into result
    from public.qira_cloud_state where owner_id = actor;
  return coalesce(result, jsonb_build_object('revision', 0, 'value', null));
end;
$$;

create or replace function public.qira_push(expected_revision integer, next_value jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := auth.uid();
  next_revision integer;
begin
  if actor is null then raise exception 'Login required' using errcode = '42501'; end if;
  if expected_revision is null or expected_revision < 0 or next_value is null
    or jsonb_typeof(next_value) <> 'object' or octet_length(next_value::text) > 10485760
    or jsonb_typeof(next_value->'state') is distinct from 'object'
    or jsonb_typeof(next_value->'attendance') is distinct from 'object'
    or jsonb_typeof(next_value->'ledger') is distinct from 'array'
  then raise exception 'Invalid snapshot' using errcode = '22023'; end if;
  if expected_revision = 0 then
    insert into public.qira_cloud_state (owner_id, revision, value) values (actor, 1, next_value)
      on conflict (owner_id) do nothing returning revision into next_revision;
  else
    update public.qira_cloud_state set revision = revision + 1, value = next_value
      where owner_id = actor and revision = expected_revision
        and (value->'ledger') <@ (next_value->'ledger')
      returning revision into next_revision;
  end if;
  return jsonb_build_object('ok', next_revision is not null, 'revision', next_revision);
end;
$$;
revoke all on function public.qira_pull() from public, anon, authenticated;
revoke all on function public.qira_push(integer, jsonb) from public, anon, authenticated;
grant execute on function public.qira_pull() to authenticated;
grant execute on function public.qira_push(integer, jsonb) to authenticated;
commit;
