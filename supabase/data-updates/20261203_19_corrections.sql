-- 제19회 기록 정정 (2026-12-03, 사용자 확인)
-- 1) T1 드림포스 32번 득점자 '박재?' → 박지우
-- 2) GS2-5 발유 정원희 경고누적 퇴장: 경고+퇴장 → 경고 2장 (규정상 다이렉트 퇴장만 −3)
-- 3) GS2-1 ZDP 메모: 인스타 ZDP 게시물로 30 이정곤 확인
-- Supabase SQL Editor에 통째로 붙여 넣고 Run. 다시 실행해도 같은 결과.
begin;
update goals set player = '박지우' where tournament_id = '19' and match_id = 'T1' and team = 'FC 드림포스' and shirt_number = '32';
update cards set card = '경고' where tournament_id = '19' and match_id = 'GS2-5' and team = '발유' and shirt_number = '20' and card = '퇴장';
update matches set note = 'ZDP는 인스타 ZDP 게시물(DfeN4k_medt) 기준 30 이정곤. 기록지의 18 김동준은 오기' where tournament_id = '19' and id = 'GS2-1';
commit;
-- 확인: 아래 세 숫자가 1, 1, 0 이면 정상 (전체 퇴장 1 = F1 킥스 이웅희)
select (select count(*) from goals where tournament_id='19' and player='박지우') as jiwoo, (select count(*) from cards where tournament_id='19' and card='퇴장') as reds, (select count(*) from cards where tournament_id='19' and match_id='GS2-5' and card='퇴장') as gs25_reds;
