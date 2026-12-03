-- 대회별 권한 점검 (로컬 PostgreSQL 전용, scripts/test-db-local.sh가 실행한다)
-- 사람: P = 플랫폼 관리자, O = test 대회 대표 운영진, E = test 대회 일반 운영진, U = 그냥 로그인한 사람
\set ON_ERROR_STOP 1
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'p@x.com'),
  ('00000000-0000-0000-0000-00000000000b', 'o@x.com'),
  ('00000000-0000-0000-0000-00000000000c', 'e@x.com'),
  ('00000000-0000-0000-0000-00000000000d', 'u@x.com');
insert into admins values ('00000000-0000-0000-0000-00000000000a', 'p@x.com');
insert into tournament_admins (tournament_id, user_id, email, role) values
  ('test', '00000000-0000-0000-0000-00000000000b', 'o@x.com', 'owner'),
  ('test', '00000000-0000-0000-0000-00000000000c', 'e@x.com', 'editor');
-- 비공개 대회 하나 (공개 화면에서 안 보여야 한다)
insert into tournaments (id, slug, name, is_public) values ('hid', 'hidden-cup', '비공개 대회', false);
insert into teams (tournament_id, name, group_name) values ('hid', '팀1', 'A');

create schema rls_test;
create function rls_test.ok(label text, cond boolean) returns void language plpgsql as $$
begin
  if cond is not true then raise exception '실패: %', label; end if;
  raise notice '통과: %', label;
end $$;

create function rls_test.as_user(sub text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(sub, ''), false);
  perform set_config('request.jwt.claims', case when sub is null then '{}' else json_build_object('sub', sub, 'email', (select email from auth.users where id = sub::uuid))::text end, false);
end $$;

grant usage on schema rls_test to anon, authenticated;
grant execute on all functions in schema rls_test to anon, authenticated;

-- 익명(로그인 안 함)
select rls_test.as_user(null); set role anon;
select rls_test.ok('익명: 19회 경기 39개 보임', (select count(*) from matches where tournament_id = '19') = 39);
select rls_test.ok('익명: 비공개 대회 안 보임', (select count(*) from tournaments where id = 'hid') = 0);
select rls_test.ok('익명: 비공개 대회 팀 안 보임', (select count(*) from teams where tournament_id = 'hid') = 0);
reset role;

-- E: test 대회 일반 운영진
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
with u as (update matches set home_score = 1, away_score = 0 where tournament_id = 'test' and id = 'TEST-1' returning 1)
select rls_test.ok('E: 자기 대회 경기 수정됨', (select count(*) from u) = 1);
with u as (update matches set home_score = 9 where tournament_id = '19' and id = 'GS3-8' returning 1)
select rls_test.ok('E: 19회 경기 수정 안 됨', (select count(*) from u) = 0);
select rls_test.ok('E: 19회 변경 이력 안 보임', (select count(*) from audit_logs where tournament_id = '19') = 0);
select rls_test.ok('E: 자기 대회 변경 이력 보임', (select count(*) from audit_logs where tournament_id = 'test') >= 1);
select rls_test.ok('E: 19회 수정자 이메일 안 보임', (select count(*) from match_editors('19')) = 0);
select rls_test.ok('E: 자기 대회 수정자 보임', (select count(*) from match_editors('test')) >= 1);
select rls_test.ok('E: my_tournaments = test 하나', (select array_agg(id || ':' || role) from my_tournaments()) = array['test:editor']);
with u as (update tournaments set name = '바뀜' where id = 'test' returning 1)
select rls_test.ok('E: 대회 설정은 못 바꿈 (대표 운영진만)', (select count(*) from u) = 0);
select rls_test.ok('E: 비공개 대회 안 보임', (select count(*) from tournaments where id = 'hid') = 0);
reset role;

do $$ begin
  set role authenticated;
  begin
    insert into goals (tournament_id, match_id, team, player) values ('19', 'GS3-8', 'FC연세 Y', '침입');
    raise exception '실패: E가 19회에 골을 넣을 수 있음';
  exception when insufficient_privilege then raise notice '통과: E: 19회 골 추가 거절';
  end;
  begin
    insert into tournament_admins (tournament_id, user_id, role) values ('test', '00000000-0000-0000-0000-00000000000d', 'editor');
    raise exception '실패: 일반 운영진이 운영진을 추가함';
  exception when insufficient_privilege then raise notice '통과: E: 운영진 추가 거절';
  end;
  reset role;
end $$;

-- O: test 대회 대표 운영진
select rls_test.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
with u as (update tournaments set branding = '{"primary":"#123456"}' where id = 'test' returning 1)
select rls_test.ok('O: 자기 대회 브랜딩 수정됨', (select count(*) from u) = 1);
with u as (update tournaments set name = '바뀜' where id = '19' returning 1)
select rls_test.ok('O: 19회 설정 수정 안 됨', (select count(*) from u) = 0);
insert into tournament_admins (tournament_id, user_id, role) values ('test', '00000000-0000-0000-0000-00000000000d', 'editor');
select rls_test.ok('O: 일반 운영진 초대됨', (select count(*) from tournament_admins where tournament_id = 'test') = 3);
reset role;
do $$ begin
  set role authenticated;
  begin
    insert into tournament_admins (tournament_id, user_id, role) values ('19', '00000000-0000-0000-0000-00000000000d', 'owner');
    raise exception '실패: 대표 운영진이 다른 대회 대표를 만듦';
  exception when insufficient_privilege then raise notice '통과: O: 다른 대회 운영진 추가 거절';
  end;
  begin
    insert into tournaments (id, slug, name) values ('x', 'x-cup', '몰래 만든 대회');
    raise exception '실패: 대표 운영진이 대회를 새로 만듦';
  exception when insufficient_privilege then raise notice '통과: O: 대회 개설 거절 (플랫폼 관리자만)';
  end;
  reset role;
end $$;

-- U: 로그인만 한 사람
select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
delete from tournament_admins where user_id = '00000000-0000-0000-0000-00000000000d';
reset role;
delete from tournament_admins where user_id = '00000000-0000-0000-0000-00000000000d';
select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
with u as (update matches set home_score = 5 where tournament_id = 'test' returning 1)
select rls_test.ok('U: 아무 경기도 못 고침', (select count(*) from u) = 0);
select rls_test.ok('U: my_tournaments 비어 있음', (select count(*) from my_tournaments()) = 0);
reset role;

-- P: 플랫폼 관리자
select rls_test.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
select rls_test.ok('P: 비공개 대회도 보임', (select count(*) from teams where tournament_id = 'hid') = 1);
insert into tournaments (id, slug, name) values ('new', 'new-cup', '새 대회');
select rls_test.ok('P: 대회 개설됨', (select count(*) from tournaments where id = 'new') = 1);
select rls_test.ok('P: my_tournaments에 전부', (select count(*) from my_tournaments()) = 4);
reset role;

-- 기록지 CSV 가져오기 (import_match_records)
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select import_match_records('test', array['TEST-1'], array['TEST-1'],
  '[{"match_id":"TEST-1","team":"테스트 A","player":"가"},{"match_id":"TEST-1","team":"테스트 B","player":"나","own_goal":true}]',
  '[{"match_id":"TEST-1","team":"테스트 A","player":"다","card":"경고"}]');
select import_match_records('test', array['TEST-1'], array['TEST-1'],
  '[{"match_id":"TEST-1","team":"테스트 A","player":"가"},{"match_id":"TEST-1","team":"테스트 B","player":"나","own_goal":true}]',
  '[{"match_id":"TEST-1","team":"테스트 A","player":"다","card":"경고"}]');
select rls_test.ok('E: 가져오기 두 번 해도 2골·1장', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-1') = 2
  and (select count(*) from cards where tournament_id = 'test' and match_id = 'TEST-1') = 1);
select rls_test.ok('E: 가져오기 변경 이력에 E 이메일', (select count(*) from audit_logs where tournament_id = 'test' and table_name = 'goals' and changed_by = 'e@x.com') >= 2);
reset role;
do $$ begin
  perform rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
  begin
    perform import_match_records('19', array['GS1-1'], array[]::text[], '[{"match_id":"GS1-1","team":"킥스","player":"침입"}]', '[]');
    raise exception '실패: E가 19회로 가져오기 가능';
  exception when insufficient_privilege then raise notice '통과: E는 19회로 가져오기 안 됨';
  end;
  begin
    perform import_match_records('test', array['TEST-1'], array[]::text[], '[{"match_id":"TEST-1","team":"엉뚱팀","player":"x"}]', '[]');
    raise exception '실패: 팀이 틀린 행이 들어감';
  exception when raise_exception then
    if sqlerrm like '실패%' then raise; end if;
    raise notice '통과: 팀이 틀리면 전부 거절';
  end;
  reset role;
end $$;
select rls_test.ok('팀 틀린 가져오기 뒤에도 기존 2골 유지', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-1') = 2);
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select import_match_records('test', array['TEST-1'], array[]::text[],
  '[{"match_id":"TEST-1","team":"테스트 A","player":"가","assist":"라","assist_number":"7"},{"match_id":"TEST-1","team":"테스트 B","player":"나","own_goal":true,"assist":""}]', '[]');
select rls_test.ok('E: 가져오기에 도움 이름·배번 저장, 빈 도움은 null',
  (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-1' and assist = '라' and assist_number = '7') = 1
  and (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-1' and assist is null) = 1);
reset role;
do $$ begin
  set role anon;
  begin
    perform import_match_records('test', array['TEST-1'], array[]::text[], '[]', '[]');
    raise exception '실패: 익명이 가져오기 실행 가능';
  exception when insufficient_privilege then raise notice '통과: 익명은 가져오기 실행 불가';
  end;
  reset role;
end $$;

-- 주소 이름 규칙
do $$ begin
  begin insert into tournaments (id, slug, name) values ('bad', 'Admin', 'x'); raise exception '실패: 대문자 slug 허용';
  exception when check_violation then raise notice '통과: 대문자 slug 거절'; end;
  begin insert into tournaments (id, slug, name) values ('bad', 'standings', 'x'); raise exception '실패: 예약어 slug 허용';
  exception when check_violation then raise notice '통과: 예약어 slug 거절'; end;
end $$;
-- 풀리그 지원 (20261203000000_league_support.sql) ---------------------------------
select rls_test.ok('19회 경기 유형 채워짐: 조별 23·토너먼트 16',
  (select count(*) filter (where stage_type = 'group') = 23 and count(*) filter (where stage_type = 'knockout') = 16 from matches where tournament_id = '19'));
select rls_test.ok('19회 단계 이름 그대로', (select count(distinct stage) from matches where tournament_id = '19') = 5);
insert into teams (tournament_id, name, group_name) values ('hid', '팀2', 'A');
insert into matches (tournament_id, id, match_date, stage, stage_type, round, home_team, away_team)
  values ('hid', 'L1-1', '2026-03-22', '1라운드', 'league', 1, '팀1', '팀2');
do $$ begin
  begin insert into matches (tournament_id, id, match_date, stage, stage_type, home_team, away_team)
          values ('hid', 'L-bad', '2026-03-22', '1라운드', 'league', '팀1', '팀2');
        raise exception '실패: 라운드 없는 풀리그 경기 허용';
  exception when check_violation then raise notice '통과: 풀리그 경기는 라운드 번호 필수'; end;
  begin insert into matches (tournament_id, id, match_date, stage, stage_type, group_name, home_team, away_team)
          values ('hid', 'G-bad', '2026-03-22', '조별', 'group', 'A', '팀1', '팀2');
        raise exception '실패: 조별 경기에 다른 단계 이름 허용';
  exception when check_violation then raise notice '통과: 조별 경기 단계 이름은 조별리그만'; end;
  begin insert into matches (tournament_id, id, match_date, stage, stage_type, home_team, away_team)
          values ('hid', 'X-bad', '2026-03-22', '1라운드', 'friendly', '팀1', '팀2');
        raise exception '실패: 없는 경기 유형 허용';
  exception when check_violation then raise notice '통과: 없는 경기 유형 거절'; end;
end $$;

insert into players (tournament_id, team, name, shirt_number, aliases) values ('hid', '팀1', '김도윤', '9', '{}'), ('hid', '팀2', '김도윤', '15', '{}');
insert into goals (tournament_id, match_id, team, player, shirt_number, player_id)
  values ('hid', 'L1-1', '팀1', '김도윤', '9', (select id from players where tournament_id = 'hid' and shirt_number = '9'));
select rls_test.ok('동명이인 두 명이 다른 선수 ID', (select count(distinct id) from players where tournament_id = 'hid' and name = '김도윤') = 2);
do $$ begin
  begin insert into goals (tournament_id, match_id, team, player, player_id)
          values ('19', 'GS3-8', 'FC연세 Y', '침입', (select id from players where tournament_id = 'hid' limit 1));
        raise exception '실패: 다른 대회 선수 ID 연결 허용';
  exception when foreign_key_violation then raise notice '통과: 다른 대회 선수 ID 연결 거절'; end;
end $$;

-- V: hid 대회 열람자(운영진 아님)
insert into auth.users values ('00000000-0000-0000-0000-00000000000e', 'v@x.com');
insert into tournament_viewers (tournament_id, user_id, email) values ('hid', '00000000-0000-0000-0000-00000000000e', 'v@x.com');

select rls_test.as_user(null); set role anon;
select rls_test.ok('익명: 비공개 대회 선수 안 보임', (select count(*) from players where tournament_id = 'hid') = 0);
select rls_test.ok('익명: 비공개 대회 경기 안 보임', (select count(*) from matches where tournament_id = 'hid') = 0);
select rls_test.ok('익명: 비공개 대회 골 안 보임', (select count(*) from goals where tournament_id = 'hid') = 0);
select rls_test.ok('익명: 공개 경기의 새 열(유형·라운드) 읽힘', (select count(*) from (select stage_type, round, venue from matches where tournament_id = '19') x) = 39);
reset role;

select rls_test.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select rls_test.ok('V: 비공개 대회 보임', (select count(*) from tournaments where id = 'hid') = 1);
select rls_test.ok('V: 비공개 대회 경기·선수·골 보임',
  (select count(*) from matches where tournament_id = 'hid') = 1 and (select count(*) from players where tournament_id = 'hid') = 2
  and (select count(*) from goals where tournament_id = 'hid') = 1);
with u as (update matches set home_score = 5 where tournament_id = 'hid' returning 1)
select rls_test.ok('V: 비공개 대회 경기 수정 안 됨', (select count(*) from u) = 0);
with u as (update players set name = '바뀜' where tournament_id = 'hid' returning 1)
select rls_test.ok('V: 선수 수정 안 됨', (select count(*) from u) = 0);
select rls_test.ok('V: my_tournaments 비어 있음 (운영진 화면 대상 아님)', (select count(*) from my_tournaments()) = 0);
reset role;
do $$ begin
  perform rls_test.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
  begin insert into tournament_viewers (tournament_id, user_id) values ('hid', '00000000-0000-0000-0000-00000000000d');
        raise exception '실패: 열람자가 다른 열람자 추가';
  exception when insufficient_privilege then raise notice '통과: 열람자는 열람자 추가 불가'; end;
  reset role;
end $$;

select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
select rls_test.ok('U: 비공개 대회 선수·경기 안 보임',
  (select count(*) from players where tournament_id = 'hid') = 0 and (select count(*) from matches where tournament_id = 'hid') = 0);
reset role;

select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select rls_test.ok('E(test 운영진): hid 선수 안 보임', (select count(*) from players where tournament_id = 'hid') = 0);
reset role;

-- 대회 묶음(collection): 비공개 묶음은 묶음 안 대회를 볼 수 있는 사람에게만
insert into collections (id, slug, name) values ('grp', 'hidden-group', '비공개 묶음');
update tournaments set collection_id = 'grp', collection_order = 1 where id = 'hid';
select rls_test.as_user(null); set role anon;
select rls_test.ok('익명: 비공개 묶음 안 보임', (select count(*) from collections where id = 'grp') = 0);
reset role;
select rls_test.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select rls_test.ok('V(묶음 안 대회 열람자): 묶음 보임', (select count(*) from collections where id = 'grp') = 1);
reset role;
select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
select rls_test.ok('U: 비공개 묶음 안 보임', (select count(*) from collections where id = 'grp') = 0);
reset role;
do $$ begin
  begin insert into collections (id, slug, name) values ('x', 'yonsei-19', '겹침'); raise exception '실패: 대회 주소와 같은 묶음 주소';
  exception when raise_exception then
    if sqlerrm like '실패%' then raise; end if;
    raise notice '통과: 대회와 같은 주소의 묶음 거절'; end;
  begin update tournaments set slug = 'hidden-group' where id = 'hid'; raise exception '실패: 묶음 주소와 같은 대회 주소';
  exception when raise_exception then
    if sqlerrm like '실패%' then raise; end if;
    raise notice '통과: 묶음과 같은 주소의 대회 거절'; end;
end $$;
update collections set is_public = true where id = 'grp';
select rls_test.as_user(null); set role anon;
select rls_test.ok('익명: 공개 묶음 보임', (select count(*) from collections where id = 'grp') = 1);
select rls_test.ok('익명: 공개 묶음이어도 비공개 대회는 안 보임', (select count(*) from tournaments where id = 'hid') = 0);
reset role;
\echo 전부 통과
