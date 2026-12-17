-- Issues #34 and #37. Run once on an existing database, BEFORE deploying the matching backend.
-- (A fresh database gets all of this from schema.sql.)
-- Fails without changing anything if two bonus questions share a qr_string.
begin;

alter table bonus_questions
  add column awarded_points int,
  add constraint bonus_questions_qr_string_key unique (qr_string);

update bonus_questions set awarded_points = points where is_solved;

create or replace function solve_bonus(p_team uuid, p_question text, p_answer text) returns jsonb
language plpgsql set search_path = public as $$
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

revoke execute on function reset_bonus(text) from public, anon, authenticated;
grant execute on function reset_bonus(text) to service_role;

commit;
