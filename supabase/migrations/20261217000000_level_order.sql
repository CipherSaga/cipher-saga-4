-- Issues #18 and #35. Run once in the Supabase SQL editor on an existing database.
-- (A fresh database gets all of this from schema.sql.)
-- Fails without changing anything if levels has duplicate or non-positive numbers.
begin;

alter table levels
  add constraint levels_level_key unique (level),
  add constraint levels_level_positive check (level >= 1);

create or replace function submit_answer(p_user uuid, p_team uuid, p_question text, p_answer text) returns boolean
language plpgsql set search_path = public as $$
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

commit;
