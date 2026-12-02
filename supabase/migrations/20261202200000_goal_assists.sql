-- 도움 기록: 기록지에 도움이 적혀 있는 대회만 쓴다 (19회는 기록 없음 → 전부 비어 있음).
-- 득점 1행에 도움 선수 이름·배번을 붙인다. 비어 있으면 '도움 없음/기록 없음'.
-- 기존 행·화면은 그대로이고, 재실행해도 안전하다.
alter table goals add column if not exists assist text;
alter table goals add column if not exists assist_number text;

-- 기록지 CSV 가져오기가 도움 열(도움, 도움배번)도 넣도록 바꾼다. 함수 이름·인자는 그대로.
create or replace function import_match_records(
  t text,
  goal_matches text[],   -- 득점을 통째로 바꿀 경기들 (득점 0골 경기도 여기 넣으면 비워진다)
  card_matches text[],   -- 카드를 통째로 바꿀 경기들
  goal_rows jsonb,       -- [{match_id, team, player, goals, shirt_number, minute, own_goal, assist, assist_number}]
  card_rows jsonb        -- [{match_id, team, player, shirt_number, card, minute}]
) returns json
language plpgsql set search_path = public as $$
declare
  bad text;
  g int; c int; dg int; dc int;
begin
  if not is_tournament_admin(t) then
    raise exception '이 대회의 운영진만 가져올 수 있습니다.' using errcode = '42501';
  end if;

  -- 경기번호·팀이 실제 경기와 맞는지 (틀린 행이 하나라도 있으면 아무것도 안 바꾼다)
  select r.match_id || ' ' || r.team into bad
  from (
    select x->>'match_id' as match_id, x->>'team' as team from jsonb_array_elements(coalesce(goal_rows, '[]')) x
    union all
    select x->>'match_id', x->>'team' from jsonb_array_elements(coalesce(card_rows, '[]')) x
  ) r
  left join matches m on m.tournament_id = t and m.id = r.match_id and r.team in (m.home_team, m.away_team)
  where m.id is null
  limit 1;
  if bad is not null then raise exception '경기번호·팀이 맞지 않는 행: %', bad; end if;

  if exists (select 1 from jsonb_array_elements(coalesce(goal_rows, '[]')) x where not (x->>'match_id' = any(goal_matches)))
     or exists (select 1 from jsonb_array_elements(coalesce(card_rows, '[]')) x where not (x->>'match_id' = any(card_matches))) then
    raise exception '바꿀 경기 목록에 없는 경기의 행이 있습니다.';
  end if;

  delete from goals where tournament_id = t and match_id = any(goal_matches);
  get diagnostics dg = row_count;
  delete from cards where tournament_id = t and match_id = any(card_matches);
  get diagnostics dc = row_count;

  insert into goals (tournament_id, match_id, team, player, goals, shirt_number, minute, own_goal, assist, assist_number)
  select t, x->>'match_id', x->>'team', x->>'player', coalesce((x->>'goals')::int, 1),
         nullif(x->>'shirt_number', ''), nullif(x->>'minute', ''), coalesce((x->>'own_goal')::boolean, false),
         nullif(x->>'assist', ''), nullif(x->>'assist_number', '')
  from jsonb_array_elements(coalesce(goal_rows, '[]')) x;
  get diagnostics g = row_count;

  insert into cards (tournament_id, match_id, team, player, shirt_number, card, minute)
  select t, x->>'match_id', x->>'team', nullif(x->>'player', ''), nullif(x->>'shirt_number', ''), x->>'card', nullif(x->>'minute', '')
  from jsonb_array_elements(coalesce(card_rows, '[]')) x;
  get diagnostics c = row_count;

  return json_build_object('deleted_goals', dg, 'deleted_cards', dc, 'goals', g, 'cards', c);
end $$;

revoke all on function import_match_records(text, text[], text[], jsonb, jsonb) from public, anon;
grant execute on function import_match_records(text, text[], text[], jsonb, jsonb) to authenticated;
