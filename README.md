# 연세배 아마추어 축구대회 웹사이트

FC연세가 운영하는 교내 축구대회(연세배)의 일정·결과, 조별 순위표, 대진표, 득점 순위를 보여주는 웹사이트다.
지금은 1단계 프로토타입이고, 제19회(2026.11) 결과를 아카이브로 띄운다.

## 화면

| 주소 | 내용 |
|---|---|
| `/` | 날짜별 일정·결과 (스코어, 승부차기, 몰수, ZDP 수훈선수) |
| `/standings` | 조별 순위표. 경기 결과에서 자동 계산 |
| `/bracket` | 1위부·2위부 대진표 (8강 → 4강 → 결승·3위결정전) |
| `/scorers` | 득점 순위. 득점 기록이 들어오면 자동 집계 |

## 순위 계산 규칙

승점(승 3, 무 1, 패 0) → 골득실 → 다득점 → 페어플레이(경고 −1, 퇴장 −3) 순서로 자동 정렬한다.
여기까지 같으면 화면에 "동률·운영진 지정 필요"가 뜨고, 승자승·추첨 결과는 운영진이 순위를 고정한다.
몰수 경기는 3:0으로 처리한다. 조당 팀 수는 고정하지 않는다(19회 H조는 2팀).

## 데이터

데이터 출처는 두 가지이고, 화면과 계산 코드는 같다.

- **Supabase**: `.env.local`에 `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`가 있으면 DB를 읽는다. 운영진 화면(`/admin`)은 이 경우에만 동작한다.
- **CSV**: 환경변수가 없으면 `data/19/*.csv`를 읽는다 (19회 아카이브 원본).

`data/19/`: `matches.csv`(39경기, GS3-7은 FC SSE 몰수패 3:0), `teams.csv`(23팀), `goals.csv`(80골, 기록지 있는 20경기, 1행=1골), `cards.csv`(경고·퇴장 20건), `standings_reference.csv`(검증용 정답 순위표).

## Supabase 세팅 (처음 한 번)

1. SQL Editor에서 `supabase/migrations/` 안의 파일을 이름 순서대로 실행 → `supabase/seed_19.sql` 실행 (점검용 테스트 대회가 필요하면 `supabase/test_tournament.sql`도)
2. Authentication → Users → Add user (Auto Confirm 체크)로 운영진 계정 생성
3. SQL Editor에서 운영진 등록:
   ```sql
   insert into admins (user_id, email) select id, email from auth.users where email = '운영진이메일';
   ```
4. `.env.example`을 `.env.local`로 복사하고 URL·anon(publishable) key 입력

권한은 DB가 막는다. 스코어·승부차기·몰수·순위 제외와 득점·카드가 바뀌면 바뀌기 전·후 값이 `audit_logs`에 자동으로 남고(운영진만 열람, 누구도 수정·삭제 불가), 운영진 화면의 "변경 이력"에서 보고 수동으로 복구한다. 누구나 읽기 가능, `admins` 표에 등록된 계정만 쓰기 가능. 경기 결과·득점·카드를 고치면 그 경기에 수정자 이메일과 시각이 자동으로 남는다.

## 운영진 화면 (`/admin`)

로그인 → 경기 선택 → 날짜·시간, 스코어, 승부차기, 몰수(공식 3:0 + 실제 스코어), 순위 제외(실격 등, 사유 필수), ZDP, 득점자·카드 입력. 저장하면 공개 화면 결과·순위가 바로 바뀐다. 잘못된 입력(몰수인데 3:0이 아님, 토너먼트 무승부인데 승부차기 없음 등)은 저장 전에 막고, 득점자 합계가 스코어와 다르면 경고만 띄운다.

8강 대진은 아직 경기가 없으면 조별 순위로 예상 대진을 보여준다. 조에 미입력 경기가 있거나 완전 동률(페어플레이까지 같음)이면 그 자리는 "미정"으로 잠긴다. 완전 동률은 운영진이 `teams.manual_rank`로 순위를 지정한다.

## 실행

```bash
npm install
npm run dev       # http://localhost:3000
npm test          # 순위 규정·19회 실제 대진·입력 검증 테스트
npm run test:db   # Supabase 권한 테스트 (로컬/테스트용 DB에서만. tests/ 파일 상단 참고)
node scripts/check-live.mjs   # 실제 DB + 배포 사이트 점검 (테스트 대회만 고침. 파일 상단 참고)
```
