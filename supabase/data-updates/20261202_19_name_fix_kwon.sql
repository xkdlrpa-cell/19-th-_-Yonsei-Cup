-- 사용자 확인: WTF 16번 '권경윤' → '권경륜' (GS1-3 1골, QF1-3 2골)
update goals set player = '권경륜' where tournament_id = '19' and team = 'WTF' and player = '권경윤';
-- 확인: 3이 나오면 정상
select count(*) as kwon_goals from goals where tournament_id = '19' and team = 'WTF' and player = '권경륜';
