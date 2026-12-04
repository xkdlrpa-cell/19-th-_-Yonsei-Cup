-- 사용자 확인(2026-12-04): FC연세 Y 18번 '배경훈' → '배경호', 28번 '우도현' → '우수환'
-- 단순 이름 오타라 경기 결과·순위는 그대로. 공식 정정(confirm_match_draft) 대신 직접 수정(감사 로그에만 남음). 재실행 안전.
update cards set player = '배경호' where tournament_id = '19' and team = 'FC연세 Y' and player = '배경훈';
update goals set player = '배경호' where tournament_id = '19' and team = 'FC연세 Y' and player = '배경훈';
update goals set assist = '배경호' where tournament_id = '19' and team = 'FC연세 Y' and assist = '배경훈';
update cards set player = '우수환' where tournament_id = '19' and team = 'FC연세 Y' and player in ('우도현', '우두현');
update goals set player = '우수환' where tournament_id = '19' and team = 'FC연세 Y' and player in ('우도현', '우두현');
update goals set assist = '우수환' where tournament_id = '19' and team = 'FC연세 Y' and assist in ('우도현', '우두현');
update players set name = '배경호' where tournament_id = '19' and team = 'FC연세 Y' and name = '배경훈';
update players set name = '우수환' where tournament_id = '19' and team = 'FC연세 Y' and name in ('우도현', '우두현');
-- 확인: 옛 이름 0, 새 이름 줄 수가 나오면 정상
select
  (select count(*) from goals where tournament_id = '19' and (player in ('배경훈','우도현','우두현') or assist in ('배경훈','우도현','우두현')))
  + (select count(*) from cards where tournament_id = '19' and player in ('배경훈','우도현','우두현')) as old_names_left,
  (select count(*) from cards where tournament_id = '19' and player = '배경호') as bae_cards,
  (select count(*) from goals where tournament_id = '19' and (player = '우수환' or assist = '우수환')) as woo_goal_rows;
