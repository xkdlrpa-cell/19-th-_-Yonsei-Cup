-- 실환경 점검용 테스트 대회. 실제 19회 데이터와 분리되어 있어 마음껏 고쳐도 된다.
-- 공개 화면: /test/standings (대회 목록에는 안 나온다), 운영진 화면: 대회 선택에서 '테스트 대회'
insert into tournaments (id, slug, name, listed) values ('test', 'test', '테스트 대회 (점검용)', false) on conflict do nothing;
insert into teams (tournament_id, name, group_name) values
  ('test', '테스트 A', 'X'), ('test', '테스트 B', 'X'), ('test', '테스트 C', 'X')
on conflict do nothing;
insert into matches (tournament_id, id, match_date, stage, group_name, home_team, away_team) values
  ('test', 'TEST-1', '2026-12-01', '조별리그', 'X', '테스트 A', '테스트 B'),
  ('test', 'TEST-2', '2026-12-01', '조별리그', 'X', '테스트 B', '테스트 C')
on conflict do nothing;
