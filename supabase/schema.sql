-- 연세배 관리 웹사이트 DB 구조 (Supabase SQL Editor에 붙여넣어 실행)
-- 원칙: 대회 단위로 분리 / 조당 팀 수 고정 안 함 / 경기 날짜·시간은 언제든 수정 가능

create table tournaments (
  id text primary key,                 -- '19', '20' ...
  name text not null,
  start_date date,
  end_date date
);

create table teams (
  id bigint generated always as identity primary key,
  tournament_id text not null references tournaments(id) on delete cascade,
  name text not null,
  group_name text not null,           -- 'A'..'H'
  affiliation text,                   -- 학과/단체 (비워도 됨)
  manual_rank int,                    -- 승자승·추첨으로 운영진이 고정한 조 순위 (평소엔 null)
  unique (tournament_id, name)
);

create table matches (
  id text not null,                   -- 'GS1-1', 'QF1-1', 'SF2-1', 'T1', 'F1'
  tournament_id text not null references tournaments(id) on delete cascade,
  match_date date not null,
  match_time time,
  stage text not null check (stage in ('조별리그','8강','4강','3위결정전','결승')),
  division text check (division in ('1위부','2위부')),
  group_name text,
  home_team text not null,
  away_team text not null,
  home_score int,                     -- null = 결과 미입력
  away_score int,
  home_pk int,
  away_pk int,
  forfeit boolean not null default false,  -- 몰수 (3:0)
  home_yellow int not null default 0,
  home_red int not null default 0,
  away_yellow int not null default 0,
  away_red int not null default 0,
  zdp_team text, zdp_number text, zdp_name text,   -- 경기별 수훈선수
  source_url text,
  note text,
  primary key (tournament_id, id),
  foreign key (tournament_id, home_team) references teams(tournament_id, name) on update cascade,
  foreign key (tournament_id, away_team) references teams(tournament_id, name) on update cascade
);

create table goals (
  id bigint generated always as identity primary key,
  tournament_id text not null,
  match_id text not null,
  team text not null,
  player text not null,
  goals int not null default 1 check (goals > 0),
  shirt_number text,
  minute text,                        -- 기록지의 득점 시각
  own_goal boolean not null default false, -- 자책골: 스코어엔 포함, 득점 순위에선 제외
  foreign key (tournament_id, match_id) references matches(tournament_id, id) on delete cascade
);

create table cards (
  id bigint generated always as identity primary key,
  tournament_id text not null,
  match_id text not null,
  team text not null,
  player text,
  shirt_number text,
  card text not null check (card in ('경고','퇴장')),
  minute text,
  foreign key (tournament_id, match_id) references matches(tournament_id, id) on delete cascade
);

-- 권한: 누구나 읽기(로그인 없음), 쓰기는 로그인한 운영진만
alter table tournaments enable row level security;
alter table teams enable row level security;
alter table matches enable row level security;
alter table goals enable row level security;
alter table cards enable row level security;

create policy "public read" on tournaments for select using (true);
create policy "public read" on teams for select using (true);
create policy "public read" on matches for select using (true);
create policy "public read" on goals for select using (true);
create policy "public read" on cards for select using (true);
-- 운영진 쓰기 정책은 2단계(운영진 로그인)에서 추가한다. 그 전까지는 대시보드에서만 수정 가능.
