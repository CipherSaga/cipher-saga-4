-- Issues #23 and #27. Run once on an existing database, BEFORE deploying the matching backend.
-- (A fresh database gets all of this from schema.sql.)
begin;

create table session_versions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version int not null default 0
);
alter table session_versions enable row level security;

create function revoke_sessions(p_user uuid) returns void
language sql set search_path = public as $$
  insert into session_versions as s (user_id, version) values (p_user, 1)
  on conflict (user_id) do update set version = s.version + 1;
$$;

create function revoke_sessions_on_ban() returns trigger
language plpgsql set search_path = public as $$
begin
  perform revoke_sessions(id) from users where team = new.id;
  return null;
end $$;

create trigger teams_revoke_sessions_on_ban
  after update of banned on teams
  for each row when (new.banned and not old.banned)
  execute function revoke_sessions_on_ban();

-- Prize eligibility. Add official subdomains to the list explicitly.
create function is_gsv_email(p_email text) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(lower(substring(p_email from '@([^@]*)$')) = any (array['gsv.ac.in']), false);
$$;

create or replace function create_team(p_user uuid, p_name text, p_code text) returns uuid
language plpgsql set search_path = public as $$
declare u users; v_id uuid; v_constraint text;
begin
  select * into u from users where id = p_user for update;
  if not found or u.team is not null then raise exception 'UNAUTHORIZED'; end if;
  begin
    insert into teams (team_name, code, owner, gsv_verified)
      values (p_name, p_code, p_user, is_gsv_email(u.email)) returning id into v_id;
  exception when unique_violation then
    get stacked diagnostics v_constraint = constraint_name;
    if v_constraint = 'teams_team_name_key' then raise exception 'NAME_TAKEN'; end if;
    raise exception 'COLLISION';
  end;
  update users set team = v_id, joined_at = now() where id = p_user;
  return v_id;
end $$;

create or replace function join_team(p_user uuid, p_code text) returns uuid
language plpgsql set search_path = public as $$
declare t teams; u users;
begin
  select * into t from teams where code = p_code for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  select * into u from users where id = p_user for update;
  if not found then raise exception 'UNAUTHORIZED'; end if;
  if (select count(*) from users where team = t.id) >= 3 then raise exception 'FULL'; end if;
  if u.team = t.id then raise exception 'ALREADY_IN_THIS_TEAM'; end if;
  if u.team is not null then raise exception 'ALREADY_IN_A_TEAM'; end if;
  if not is_gsv_email(u.email) then
    update teams set gsv_verified = false where id = t.id;
  end if;
  update users set team = t.id, joined_at = now() where id = p_user;
  return t.id;
end $$;

create or replace function leave_team(p_user uuid) returns void
language plpgsql set search_path = public as $$
declare v_team uuid;
begin
  select team into v_team from users where id = p_user;
  if v_team is null then raise exception 'NO_TEAM'; end if;
  perform 1 from teams where id = v_team for update;
  update users set team = null, joined_at = null where id = p_user and team = v_team;
  if not found then raise exception 'NO_TEAM'; end if;
  if not exists (select 1 from users where team = v_team) then
    delete from teams where id = v_team;
  else
    update teams set
      owner = (select id from users where team = v_team order by joined_at limit 1),
      gsv_verified = not exists (select 1 from users where team = v_team and not is_gsv_email(email))
    where id = v_team;
  end if;
end $$;

update teams t set gsv_verified = not exists (
  select 1 from users where team = t.id and not is_gsv_email(email)
) where exists (select 1 from users where team = t.id);

revoke execute on function revoke_sessions(uuid), revoke_sessions_on_ban(), is_gsv_email(text) from public, anon, authenticated;
grant execute on function revoke_sessions(uuid), revoke_sessions_on_ban(), is_gsv_email(text) to service_role;

commit;
