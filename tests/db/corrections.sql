-- 3단계 정정 이력 점검. match_input.sql 뒤에 이어서 실행한다(TEST-2는 이미 확정됐고 도움 1건이 정정된 상태).
\set ON_ERROR_STOP 1

-- 지금 경기 상태를 그대로 확정 요청 형태로 만든다 (변경 없는 재확정용)
create function rls_test.payload(t text, m text) returns jsonb language sql as $$
  select jsonb_build_object(
    'home_score', mm.home_score, 'away_score', mm.away_score, 'home_pk', mm.home_pk, 'away_pk', mm.away_pk, 'forfeit', mm.forfeit,
    'zdp_team', mm.zdp_team, 'zdp_number', mm.zdp_number, 'zdp_name', mm.zdp_name,
    'goals', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'team', g.team, 'player', g.player, 'goals', g.goals, 'shirt_number', g.shirt_number,
               'minute', g.minute, 'own_goal', g.own_goal, 'assist', g.assist, 'assist_number', g.assist_number) order by g.id)
               from goals g where g.tournament_id = t and g.match_id = m), '[]'),
    'cards', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'team', c.team, 'player', c.player, 'shirt_number', c.shirt_number,
               'card', c.card, 'minute', c.minute) order by c.id)
               from cards c where c.tournament_id = t and c.match_id = m), '[]'))
  from matches mm where mm.tournament_id = t and mm.id = m
$$;
create function rls_test.ver(t text, m text) returns timestamptz language sql as $$
  select updated_at from matches where tournament_id = t and id = m
$$;
grant execute on all functions in schema rls_test to anon, authenticated;
create table rls_test.cnt (k text primary key, n bigint);
grant all on rls_test.cnt to authenticated;

-- 앞 단계(match_input)의 도움 정정이 정정 1건으로 남았는지
select rls_test.ok('C: 앞 단계 도움 정정 = 정정 1건', (select count(*) from corrections where tournament_id = 'test' and match_id = 'TEST-2') = 1);
select rls_test.ok('C: 사유만 적으면 분류는 기타', (select category from corrections where tournament_id = 'test' and match_id = 'TEST-2') = '기타');
select rls_test.ok('C: 요약 = 도움 추가 한 줄',
  (select lines from corrections where tournament_id = 'test' and match_id = 'TEST-2') = '["도움 추가: 40'' 11 마바 (테스트 C) ← 5 자차"]'::jsonb);
select rls_test.ok('C: 이력 줄에 같은 묶음 번호',
  (select count(*) from audit_logs a join corrections c on c.id = a.correction_id where c.match_id = 'TEST-2') = 1);
select rls_test.ok('C: 처음 확정 이력에는 묶음 번호 없음',
  (select count(*) from audit_logs where tournament_id = 'test' and match_id = 'TEST-2' and correction_id is null) > 0);

select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
insert into rls_test.cnt select 'audit', count(*) from audit_logs where tournament_id = 'test' and match_id = 'TEST-2';

-- 변경 없는 재확정: 사유 없이 통과, 정정 아님, 이력도 안 늘어남
select rls_test.ok('C: 변경 없는 재확정은 사유 없이 통과',
  (confirm_match_draft('test', 'TEST-2', rls_test.payload('test', 'TEST-2'), rls_test.ver('test', 'TEST-2'), null, 10) ->> 'corrected') = 'false');
select rls_test.ok('C: 변경 없는 재확정은 정정 아님', (select count(*) from corrections where match_id = 'TEST-2') = 1);
select rls_test.ok('C: 변경 없는 재확정은 이력 안 늘어남',
  (select count(*) from audit_logs where tournament_id = 'test' and match_id = 'TEST-2') = (select n from rls_test.cnt where k = 'audit'));

-- 실제 변경인데 사유 분류 없음: 거절, 아무것도 안 바뀜
select rls_test.fails('C: 바뀐 게 있는데 사유 없으면 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', %L, %L, null, 11)$q$,
    jsonb_set(rls_test.payload('test', 'TEST-2'), '{goals,0,assist}', '"새도움"'), rls_test.ver('test', 'TEST-2')), '수정 사유');
select rls_test.ok('C: 거절 뒤 도움 그대로', (select count(*) from goals where match_id = 'TEST-2' and assist = '새도움') = 0);
select rls_test.ok('C: 거절 뒤 이력 그대로',
  (select count(*) from audit_logs where tournament_id = 'test' and match_id = 'TEST-2') = (select n from rls_test.cnt where k = 'audit'));
select rls_test.fails('C: 없는 사유 분류 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', %L, %L, null, 11, '그냥')$q$,
    jsonb_set(rls_test.payload('test', 'TEST-2'), '{goals,0,assist}', '"새도움"'), rls_test.ver('test', 'TEST-2')), '분류');

-- 카드 정정: 공개 요약엔 선수 이름 없음, 운영진 요약엔 있음, 내부 메모는 운영진만
insert into rls_test.v select 'before_card', rls_test.ver('test', 'TEST-2');
create temp table r_card as select confirm_match_draft('test', 'TEST-2',
  jsonb_set(rls_test.payload('test', 'TEST-2'), '{cards,0,card}', '"퇴장"'), rls_test.ver('test', 'TEST-2'), '내부메모XYZ', 12, '오입력') r;
select rls_test.ok('C: 카드 정정 성공', (select (r->>'corrected')::boolean from r_card));
select rls_test.ok('C: 돌려준 요약에 이름 없음', (select position('사아' in r::text) = 0 and position('내부메모' in r::text) = 0 from r_card));
select rls_test.ok('C: 공개 요약 = 이름 없는 카드 줄', (select lines from corrections where category = '오입력') = '["퇴장 기록 수정 (테스트 C)"]'::jsonb);
select rls_test.ok('C: 운영진 요약엔 이름', (select admin_lines->>0 from corrections where category = '오입력') like '%4 사아%');
select rls_test.ok('C: 운영진은 메모 봄', (select memo from corrections where category = '오입력') = '내부메모XYZ');
select rls_test.fails('C: 같은 정정 요청이 두 번 오면 거절',
  format($q$select confirm_match_draft('test', 'TEST-2', %L, %L, '내부메모XYZ', 12, '오입력')$q$,
    jsonb_set(rls_test.payload('test', 'TEST-2'), '{cards,0,card}', '"경고"'), (select ts from rls_test.v where k = 'before_card')), '먼저 바뀌었');
select rls_test.ok('C: 두 번째 요청 뒤에도 정정 2건', (select count(*) from corrections where match_id = 'TEST-2') = 2);
select rls_test.ok('C: 운영진 화면 원시 이력에 고친 사람 메일',
  (select count(*) from audit_logs where correction_id = (select (r->'correction'->>'id')::uuid from r_card) and changed_by = 'e@x.com') = 1);

-- 정정 기록을 함수로 직접 만들 수 없다
select rls_test.ok('C: 이력 없는 번호로는 정정 안 만들어짐', record_correction('test', 'TEST-2', gen_random_uuid(), '기타', null) is null);
select rls_test.fails('C: 이미 기록된 번호 재사용 거절',
  format($q$select record_correction('test', 'TEST-2', %L, '기타', null)$q$, (select r->'correction'->>'id' from r_card)), '이미 기록된');
select rls_test.fails('C: 다른 대회 정정 못 만듦', $q$select record_correction('hid', 'L1-1', gen_random_uuid(), '기타', null)$q$, '운영진');
select rls_test.fails('C: 정정 표에 직접 쓰기 못 함',
  $q$insert into corrections (id, tournament_id, match_id, category, lines, admin_lines, created_by) values (gen_random_uuid(), 'test', 'TEST-2', '기타', '[]', '[]', 'x')$q$);
reset role;

-- 공개 읽기
insert into corrections (id, tournament_id, match_id, category, memo, lines, admin_lines, created_by)
  values (gen_random_uuid(), 'hid', 'L1-1', '기록 누락', '비공개메모', '["도움 추가: 테스트"]', '["도움 추가: 테스트"]', 'o@x.com');

select rls_test.as_user(null); set role anon;
select rls_test.ok('익명: 공개 대회 정정 2건', (select count(*) from public_corrections('test')) = 2);
select rls_test.ok('익명: 공개 정정에 메일·메모 없음',
  (select position('@' in json_agg(x)::text) = 0 and position('메모' in json_agg(x)::text) = 0 from public_corrections('test') x));
select rls_test.ok('익명: 비공개 대회 정정 안 보임', (select count(*) from public_corrections('hid')) = 0);
select rls_test.fails('익명: 정정 표 직접 못 읽음', $q$select * from corrections$q$);
reset role;

select rls_test.as_user('00000000-0000-0000-0000-00000000000e'); set role authenticated;
select rls_test.ok('V: 열람 계정은 비공개 대회 정정 봄', (select count(*) from public_corrections('hid')) = 1);
select rls_test.ok('V: 정정 표 직접 읽으면 0줄(메모 안 보임)', (select count(*) from corrections) = 0);
reset role;

select rls_test.as_user('00000000-0000-0000-0000-00000000000d'); set role authenticated;
select rls_test.ok('U: 다른 사람은 비공개 대회 정정 못 봄', (select count(*) from public_corrections('hid')) = 0);
select rls_test.ok('U: 정정 표 0줄', (select count(*) from corrections) = 0);
reset role;

select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select rls_test.ok('E(test 운영진): hid 정정 표 안 보임', (select count(*) from corrections where tournament_id = 'hid') = 0);
reset role;

update tournaments set rules = coalesce(rules, '{}') || '{"corrections":{"public":false}}' where id = 'test';
select rls_test.as_user(null); set role anon;
select rls_test.ok('익명: 공개 끈 대회는 정정 목록 비어 있음', (select count(*) from public_corrections('test')) = 0);
reset role;
update tournaments set rules = rules - 'corrections' where id = 'test';

-- 시연용 대회: 정정한 뒤 초기화하면 정정 기록도 지워짐
select rls_test.as_user('00000000-0000-0000-0000-00000000000c'); set role authenticated;
select rls_test.ok('E: 시연용 대회 도움 정정',
  (confirm_match_draft('demo1', 'TEST-2', $j${"home_score":1,"away_score":0,"goals":[{"team":"테스트 B","player":"가나","minute":"10","assist":"다라"}]}$j$,
     rls_test.ver('demo1', 'TEST-2'), null, 1) ->> 'corrected') = 'false');
select rls_test.ok('E: 시연용 대회 정정 1건',
  (confirm_match_draft('demo1', 'TEST-2', jsonb_set(rls_test.payload('demo1', 'TEST-2'), '{goals,0,assist}', '"마바"'),
     rls_test.ver('demo1', 'TEST-2'), null, 2, '기록 누락') ->> 'corrected')::boolean);
select rls_test.ok('E: 초기화 전 정정 있음', (select count(*) from corrections where tournament_id = 'demo1') = 1);
select reset_demo_tournament('demo1');
select rls_test.ok('E: 초기화 뒤 정정 기록 0', (select count(*) from corrections where tournament_id = 'demo1') = 0);
reset role;
\echo 정정 이력 점검 전부 통과
