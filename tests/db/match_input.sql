-- 2단계 모바일 입력(임시 저장·확정·시연용 대회) 점검. rls_multi_tournament.sql 뒤에 이어서 실행한다(같은 사람·도우미 사용).
\set ON_ERROR_STOP 1

create function rls_test.fails(label text, q text, expect text default null) returns void language plpgsql as $$
begin
  begin
    execute q;
  exception when others then
    if expect is not null and position(expect in sqlerrm) = 0 then
      raise exception '실패: % (다른 오류: %)', label, sqlerrm;
    end if;
    raise notice '통과: %', label;
    return;
  end;
  raise exception '실패: % (오류가 나야 함)', label;
end $$;
grant execute on function rls_test.fails(text, text, text) to anon, authenticated;

create table rls_test.v (k text primary key, ts timestamptz);
grant all on rls_test.v to authenticated;

-- 결과 없는 경기 하나 준비 (TEST-2: 테스트 B vs 테스트 C)
update matches set home_score = null, away_score = null where tournament_id = 'test' and id = 'TEST-2';
insert into rls_test.v select 'base', updated_at from matches where tournament_id = 'test' and id = 'TEST-2';

-- U: 권한 없음
select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
select rls_test.fails('U: 임시 저장 못 함', $q$select save_match_draft('test', 'TEST-2', '{}', null, 1)$q$, '운영진');
select rls_test.ok('U: 임시 저장본 안 보임', (select count(*) from match_drafts) = 0);
select rls_test.fails('U: 확정 못 함', $q$select confirm_match_draft('test', 'TEST-2', '{"home_score":0,"away_score":0}', null, null, 1)$q$, '운영진');
reset role;

-- E: 임시 저장
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select rls_test.ok('E: 임시 저장 rev 1', (save_match_draft('test', 'TEST-2', '{"x":1}', (select ts from rls_test.v where k = 'base'), 1) ->> 'saved')::boolean);
select rls_test.ok('E: 같은 번호 다시 오면 안 덮음', not (save_match_draft('test', 'TEST-2', '{"x":0}', null, 1) ->> 'saved')::boolean);
select rls_test.ok('E: 늦게 온 옛 번호 안 덮음', not (save_match_draft('test', 'TEST-2', '{"x":0}', null, 0) ->> 'saved')::boolean);
select rls_test.ok('E: 저장된 값은 rev 1 그대로', (select data->>'x' from match_drafts where match_id = 'TEST-2') = '1');
select rls_test.fails('E: 다른 대회 경기 임시 저장 못 함', $q$select save_match_draft('19', 'GS3-8', '{}', null, 1)$q$, '운영진');

-- E: 확정 실패 경우들 (아무것도 안 바뀌어야 함)
select rls_test.fails('E: 버전 다르면 확정 거절',
  $q$select confirm_match_draft('test', 'TEST-2', '{"home_score":1,"away_score":0,"goals":[{"team":"테스트 B","player":"가"}]}', now() - interval '1 day', null, 2)$q$, '먼저 바뀌었');
select rls_test.fails('E: 득점 합≠스코어 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', '{"home_score":2,"away_score":0,"goals":[{"team":"테스트 B","player":"가"}]}', %L, null, 2)$q$, (select ts from rls_test.v where k = 'base')), '득점 기록 합');
select rls_test.fails('E: 다른 팀 득점 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', '{"home_score":1,"away_score":0,"goals":[{"team":"테스트 A","player":"가"}]}', %L, null, 2)$q$, (select ts from rls_test.v where k = 'base')), '이 경기 팀이 아닌');
select rls_test.ok('E: 실패 뒤 결과 그대로 비어 있음', (select home_score from matches where tournament_id = 'test' and id = 'TEST-2') is null);
select rls_test.ok('E: 실패 뒤 득점 0', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-2') = 0);

-- E: 확정 성공 (2:1, 득점 3줄, 카드 1장, 새 선수 1명)
insert into rls_test.v select 'after1', (confirm_match_draft('test', 'TEST-2', $j${
  "home_score":2,"away_score":1,"zdp_team":"테스트 B","zdp_number":"9","zdp_name":"가나",
  "goals":[{"team":"테스트 B","player":"가나","shirt_number":"9","minute":"10"},
           {"team":"테스트 B","player":"다라","shirt_number":"7","minute":"30","assist":"가나","assist_number":"9"},
           {"team":"테스트 C","player":"마바","shirt_number":"11","minute":"40"}],
  "cards":[{"team":"테스트 C","player":"사아","shirt_number":"4","card":"경고","minute":"20"}],
  "new_players":[{"team":"테스트 B","name":"가나","shirt_number":"9"}]
}$j$, (select ts from rls_test.v where k = 'base'), null, 2) ->> 'version')::timestamptz;
select rls_test.ok('E: 확정 후 스코어 2:1', (select home_score = 2 and away_score = 1 from matches where tournament_id = 'test' and id = 'TEST-2'));
select rls_test.ok('E: 확정 후 득점 3줄·카드 1장', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-2') = 3
  and (select count(*) from cards where tournament_id = 'test' and match_id = 'TEST-2') = 1);
select rls_test.ok('E: 새 선수 명단 추가 + 득점에 선수 ID 연결',
  (select player_id is not null from goals where tournament_id = 'test' and match_id = 'TEST-2' and player = '가나'));
select rls_test.ok('E: 임시 저장본 확정됨으로 바뀜', (select status from match_drafts where match_id = 'TEST-2') = 'confirmed');
select rls_test.ok('E: 확정 뒤 늦게 온 저장(rev 2) 안 받음', not (save_match_draft('test', 'TEST-2', '{"x":9}', null, 2) ->> 'saved')::boolean);
select rls_test.fails('E: 같은 확정 요청이 두 번 오면 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', '{"home_score":2,"away_score":1}', %L, null, 3)$q$, (select ts from rls_test.v where k = 'base')), '먼저 바뀌었');
select rls_test.ok('E: 두 번째 요청 뒤에도 득점 3줄', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-2') = 3);

-- E: 정정 (사유 필수, 바뀐 득점 한 줄만 이력에 남음)
select rls_test.fails('E: 결과 있는 경기 사유 없이 정정 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', '{"home_score":0,"away_score":0}', %L, '', 3)$q$, (select ts from rls_test.v where k = 'after1')), '수정 사유');
create temp table n_before as select count(*) n from audit_logs where tournament_id = 'test' and match_id = 'TEST-2' and table_name = 'goals';
select rls_test.ok('E: 사유 넣고 정정 성공', (confirm_match_draft('test', 'TEST-2', (select jsonb_build_object(
  'home_score', 2, 'away_score', 1, 'zdp_team', '테스트 B', 'zdp_number', '9', 'zdp_name', '가나',
  'goals', (select jsonb_agg(jsonb_build_object('id', id, 'team', team, 'player', player, 'shirt_number', shirt_number, 'minute', minute,
             'assist', case when player = '마바' then '자차' else assist end, 'assist_number', case when player = '마바' then '5' else assist_number end) order by id)
            from goals where tournament_id = 'test' and match_id = 'TEST-2'),
  'cards', (select jsonb_agg(jsonb_build_object('id', id, 'team', team, 'player', player, 'shirt_number', shirt_number, 'card', card, 'minute', minute))
            from cards where tournament_id = 'test' and match_id = 'TEST-2'))),
  (select ts from rls_test.v where k = 'after1'), '도움 누락 정정', 3) ->> 'corrected')::boolean);
select rls_test.ok('E: 득점 이력은 바뀐 1줄만 추가',
  (select count(*) from audit_logs where tournament_id = 'test' and match_id = 'TEST-2' and table_name = 'goals') - (select n from n_before) = 1);
select rls_test.ok('E: 그 이력은 update', (select action from audit_logs where tournament_id = 'test' and match_id = 'TEST-2' and table_name = 'goals' order by id desc limit 1) = 'update');
select rls_test.ok('E: 득점 이력에 수정 사유', (select reason from audit_logs where tournament_id = 'test' and match_id = 'TEST-2' and table_name = 'goals' order by id desc limit 1) = '기타 · 도움 누락 정정');
reset role;
select rls_test.ok('E: 경기 행 사유는 비워짐', (select edit_reason from matches where tournament_id = 'test' and id = 'TEST-2') is null);
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select rls_test.ok('E: 득점 행 번호 유지(3줄 그대로)', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-2') = 3);
select rls_test.fails('E: 다른 경기 득점 번호로 고치기 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', '{"home_score":1,"away_score":1,"goals":[{"id":%s,"team":"테스트 B","player":"x"},{"team":"테스트 C","player":"y"}]}', %L, '사유', 4)$q$,
    (select min(id) from goals where tournament_id = '19'), (select updated_at from matches where tournament_id = 'test' and id = 'TEST-2')), '다른 경기의 기록');
reset role;

-- 시연용 대회
select rls_test.as_user('00000000-0000-0000-0000-00000000000b'); set role authenticated;
select rls_test.fails('O: 실제 대회를 시연용으로 못 바꿈', $q$update tournaments set is_demo = true, demo_source = '19' where id = 'test'$q$, '플랫폼 관리자');
reset role;
select rls_test.as_user('00000000-0000-0000-0000-00000000000a'); set role authenticated;
insert into tournaments (id, slug, name, is_public, is_demo, demo_source, demo_blank) values ('demo1', 'demo-1', '시연용', false, true, 'test', array['TEST-2']);
insert into tournament_admins (tournament_id, user_id, email, role) values ('demo1', '00000000-0000-0000-0000-00000000000c', 'e@x.com', 'editor');
reset role;
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select rls_test.ok('E: 시연용 대회 초기화 = 원본 경기 2개', (reset_demo_tournament('demo1') ->> 'matches')::int = 2);
select rls_test.ok('E: 비워 둘 경기는 결과·득점 없음', (select home_score from matches where tournament_id = 'demo1' and id = 'TEST-2') is null
  and (select count(*) from goals where tournament_id = 'demo1' and match_id = 'TEST-2') = 0);
select rls_test.ok('E: 나머지 경기는 원본 결과', (select home_score from matches where tournament_id = 'demo1' and id = 'TEST-1') = (select home_score from matches where tournament_id = 'test' and id = 'TEST-1'));
select rls_test.ok('E: 시연용 이력은 비워짐', (select count(*) from audit_logs where tournament_id = 'demo1') = 0);
select rls_test.ok('E: 원본 대회는 그대로', (select count(*) from goals where tournament_id = 'test' and match_id = 'TEST-2') = 3);
select rls_test.fails('E: 실제 대회는 초기화 안 됨', $q$select reset_demo_tournament('test')$q$, '시연용 대회가 아닙니다');
reset role;
select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
select rls_test.fails('U: 시연용 대회 초기화 못 함', $q$select reset_demo_tournament('demo1')$q$);
reset role;
\echo 모바일 입력 점검 전부 통과
