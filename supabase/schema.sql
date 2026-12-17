-- Cipher Saga schema. Paste into Supabase Dashboard -> SQL Editor -> Run.
-- All access goes through the Express backend (service role key): RLS is on
-- with no policies, so the public anon key can read/write nothing.

create table teams (
  id               uuid primary key default gen_random_uuid(),
  team_name        text not null constraint teams_team_name_key unique,
  code             text not null constraint teams_code_key unique,
  owner            uuid,
  level            int not null default 1,
  banned           boolean not null default false,
  gsv_verified     boolean not null default false,
  bonus_points     int not null default 0,
  bonus_score      int not null default 0,
  completed_levels text[] not null default '{}',
  scanned_qr_codes text[] not null default '{}',
  active_bonuses   text[] not null default '{}',
  solved_bonuses   text[] not null default '{}',
  created          timestamptz not null default now(),
  last_change      timestamptz not null default now()
);

create table users (
  id        uuid primary key references auth.users (id) on delete cascade,
  first     text not null,
  last      text not null,
  username  text not null unique,
  email     text not null default '',
  role      text not null default 'user',
  team      uuid references teams (id) on delete set null,
  joined_at timestamptz,
  created   timestamptz not null default now()
);
create index on users (team);

create table levels (
  id         text primary key default gen_random_uuid()::text,
  prompt     text not null,
  answer     text not null,
  level      int not null constraint levels_level_key unique constraint levels_level_positive check (level >= 1),
  comment    text not null default '',
  files      jsonb not null default '[]',
  images     jsonb not null default '[]',
  creator    uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table bonus_questions (
  id                text primary key default gen_random_uuid()::text,
  title             text not null,
  description       text not null,
  hint              text not null default '',
  answer            text not null,
  qr_string         text not null constraint bonus_questions_qr_string_key unique,
  points            int not null default 0,
  negative_points   int not null default 0,
  image_url         text not null default '',
  is_solved         boolean not null default false,
  is_visible        boolean not null default true,
  solved_by_team_id uuid references teams (id) on delete set null,
  solved_at         timestamptz,
  awarded_points    int,
  creator           uuid,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

-- Legacy bonus flow (/api/bonus/claim and /api/bonus/submit)
create table bonuses (
  id              text primary key,
  hint            text,
  question        text,
  answer          text not null default '',
  points          int not null default 10,
  negative_points int not null default 0,
  is_claimed      boolean not null default false,
  claimed_by      uuid references teams (id) on delete set null,
  claimed_at      timestamptz,
  is_solved       boolean not null default false,
  solved_at       timestamptz
);

create table logs (
  id      bigint generated always as identity primary key,
  team_id uuid not null,
  data    jsonb not null
);
create index on logs (team_id);

create table site_settings (
  id                  text primary key,
  game_start_time     timestamptz not null default '2026-03-10T06:30:00Z',
  game_end_time       timestamptz not null default '2026-03-13T06:30:00Z',
  maintenance_mode    boolean not null default false,
  maintenance_message text not null default 'The game is currently under maintenance. Please check back soon!',
  updated_at          timestamptz not null default now(),
  updated_by          uuid
);
insert into site_settings (id) values ('main');

alter table teams           enable row level security;
alter table users           enable row level security;
alter table levels          enable row level security;
alter table bonus_questions enable row level security;
alter table bonuses         enable row level security;
alter table logs            enable row level security;
alter table site_settings   enable row level security;

create table session_versions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version int not null default 0
);
alter table session_versions enable row level security;

-- Functions below replace the Firestore transactions. Each call is atomic.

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

create function add_log(p_team uuid, p_data jsonb) returns void
language sql as $$
  insert into logs (team_id, data) values (p_team, p_data || jsonb_build_object(
    'timestamp', to_char(now() at time zone 'Asia/Kolkata', 'FMDD/FMMM/YYYY, FMHH12:MI:SS am')));
$$;

create function create_team(p_user uuid, p_name text, p_code text) returns uuid
language plpgsql as $$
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

create function join_team(p_user uuid, p_code text) returns uuid
language plpgsql as $$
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

create function leave_team(p_user uuid) returns void
language plpgsql as $$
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

create function submit_answer(p_user uuid, p_team uuid, p_question text, p_answer text) returns boolean
language plpgsql as $$
declare t teams; v_answer text; v_level int; v_correct boolean;
begin
  select lower(answer), level into v_answer, v_level from levels where id = p_question;
  if not found then raise exception 'QUESTION_NOT_FOUND'; end if;
  select * into t from teams where id = p_team for update;
  if not found then raise exception 'TEAM_MISSING'; end if;
  if p_question = any (t.completed_levels) then return true; end if;
  if v_level <> t.level then raise exception 'LEVEL_LOCKED'; end if;
  v_correct := p_answer = v_answer;
  if v_correct then
    update teams set completed_levels = array_append(completed_levels, p_question),
      level = level + 1, last_change = now() where id = p_team;
  end if;
  perform add_log(p_team, jsonb_build_object(
    'questionId', p_question, 'entered', p_answer, 'userId', p_user,
    'type', case when v_correct then 'correct_answer' else 'wrong_answer' end));
  return v_correct;
end $$;

create function scan_qr(p_team uuid, p_qr text) returns void
language sql as $$
  update teams set scanned_qr_codes = array_append(scanned_qr_codes, p_qr)
  where id = p_team and not (p_qr = any (scanned_qr_codes));
$$;

create or replace function solve_bonus(p_team uuid, p_question text, p_answer text) returns jsonb
language plpgsql as $$
declare q bonus_questions;
begin
  select * into q from bonus_questions where id = p_question for update;
  if not found then raise exception 'QUESTION_NOT_FOUND'; end if;
  if q.is_solved then raise exception 'ALREADY_SOLVED'; end if;
  if not q.is_visible then raise exception 'NOT_ACTIVE'; end if;
  if not exists (select 1 from teams where id = p_team and q.qr_string = any (scanned_qr_codes)) then
    raise exception 'NOT_SCANNED';
  end if;
  if lower(trim(p_answer)) <> lower(trim(q.answer)) then
    update teams set bonus_points = bonus_points - abs(q.negative_points) where id = p_team;
    return jsonb_build_object('correct', false, 'penalty', abs(q.negative_points));
  end if;
  update bonus_questions set is_solved = true, solved_by_team_id = p_team,
    solved_at = now(), is_visible = false, awarded_points = q.points where id = p_question;
  update teams set bonus_points = bonus_points + q.points where id = p_team;
  return jsonb_build_object('correct', true, 'points', q.points);
end $$;

create function reset_bonus(p_question text) returns void
language plpgsql set search_path = public as $$
declare q bonus_questions;
begin
  select * into q from bonus_questions where id = p_question for update;
  if not found then raise exception 'QUESTION_NOT_FOUND'; end if;
  if q.is_solved and q.solved_by_team_id is not null then
    update teams set bonus_points = bonus_points - coalesce(q.awarded_points, q.points) where id = q.solved_by_team_id;
  end if;
  update bonus_questions set is_solved = false, solved_by_team_id = null, solved_at = null,
    awarded_points = null, is_visible = true where id = p_question;
end $$;

create function claim_bonus(p_user uuid, p_team uuid, p_qr text) returns jsonb
language plpgsql as $$
declare b bonuses;
begin
  select * into b from bonuses where id = p_qr for update;
  if not found then raise exception 'BONUS_NOT_FOUND'; end if;
  if b.is_claimed then
    if b.claimed_by = p_team then
      return jsonb_build_object('alreadyClaimedByUs', true, 'hint', b.hint, 'question', b.question);
    end if;
    raise exception 'ALREADY_CLAIMED';
  end if;
  update bonuses set is_claimed = true, claimed_by = p_team, claimed_at = now(), is_solved = false where id = p_qr;
  update teams set
    active_bonuses = case when p_qr = any (active_bonuses) then active_bonuses else array_append(active_bonuses, p_qr) end,
    last_change = now()
  where id = p_team;
  perform add_log(p_team, jsonb_build_object('type', 'bonus_scan', 'bonusId', p_qr, 'userId', p_user));
  return jsonb_build_object('hint', coalesce(nullif(b.hint, ''), 'No hint provided.'),
    'question', coalesce(nullif(b.question, ''), 'No question provided.'));
end $$;

create function submit_bonus(p_user uuid, p_team uuid, p_qr text, p_answer text) returns jsonb
language plpgsql as $$
declare b bonuses; v_answer text := lower(trim(p_answer)); v_points int;
begin
  select * into b from bonuses where id = p_qr for update;
  if not found then raise exception 'BONUS_NOT_FOUND'; end if;
  if b.claimed_by is distinct from p_team then raise exception 'NOT_OWNER'; end if;
  if b.is_solved then return jsonb_build_object('alreadySolved', true); end if;
  if v_answer = lower(trim(b.answer)) then
    v_points := coalesce(nullif(b.points, 0), 10);
    update bonuses set is_solved = true, solved_at = now() where id = p_qr;
    update teams set bonus_score = bonus_score + v_points,
      solved_bonuses = array_append(solved_bonuses, p_qr), last_change = now() where id = p_team;
    perform add_log(p_team, jsonb_build_object('type', 'bonus_solve_correct', 'bonusId', p_qr, 'userId', p_user));
    return jsonb_build_object('correct', true, 'points', v_points);
  end if;
  update teams set bonus_score = bonus_score - abs(b.negative_points), last_change = now() where id = p_team;
  perform add_log(p_team, jsonb_build_object('type', 'bonus_solve_fail', 'bonusId', p_qr, 'userId', p_user, 'answer', v_answer));
  return jsonb_build_object('correct', false, 'penalty', abs(b.negative_points));
end $$;

do $$ declare f regprocedure; begin
  for f in select oid::regprocedure from pg_proc where pronamespace = 'public'::regnamespace and prokind = 'f' loop
    execute format('alter function %s set search_path = public', f);
  end loop;
end $$;

-- Only the backend may call these.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
