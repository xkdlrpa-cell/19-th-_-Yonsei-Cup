-- 공개 데이터 범위 정리: 운영진 이메일(updated_by)과 수정 사유(edit_reason)는 누구나 읽을 수 있는 경기 표에서 빼고,
-- 운영진만 match_editors() 함수로 볼 수 있게 한다. (가입만 하면 되는 일반 로그인 계정도 못 읽는다)
-- 주의: matches 표에 새 열을 추가하면 아래 grant 목록에도 넣어야 공개 화면이 그 열을 읽을 수 있다.

revoke select on matches from anon, authenticated;
grant select (tournament_id, id, match_date, match_time, stage, division, group_name, home_team, away_team,
              home_score, away_score, home_pk, away_pk, forfeit, original_home_score, original_away_score,
              excluded, excluded_reason, zdp_team, zdp_number, zdp_name, source_url, note, updated_at)
  on matches to anon, authenticated;

create or replace function match_editors(t text)
returns table (id text, updated_by text) language sql stable security definer set search_path = public as $$
  select m.id, m.updated_by from matches m where m.tournament_id = t and is_admin()
$$;
revoke all on function match_editors(text) from public, anon;
grant execute on function match_editors(text) to authenticated;
