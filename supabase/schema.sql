-- 연세배 관리 웹사이트 DB 구조
-- Supabase 대시보드 > SQL Editor에 이 파일 전체를 붙여넣고 Run. 그 다음 seed_19.sql을 Run.
-- 원칙: 대회 단위로 분리 / 조당 팀 수 고정 안 함 / 경기 날짜·시간은 언제든 수정 가능

create table tournaments (
  id text primary key,                 -- '19', '20' ...
  name text not null,
  start_date date,
  end_date date
);

create table teams (
  tournament_id text not null references tournaments(id) on delete cascade,
  name text not null,
  group_name text not null,            -- 'A'..'H'
  affiliation text,                    -- 학과/단체 (비워도 됨)
  manual_rank int,                     -- 승자승·추첨으로 운영진이 고정한 조 순위 (평소엔 비워 둠)
  primary key (tournament_id, name)
);

create table matches (
  tournament_id text not null references tournaments(id) on delete cascade,
  id text not null,                    -- 'GS1-1', 'QF1-1', 'SF2-1', 'T1', 'F1'
  match_date date not null,
  match_time time,
  stage text not null check (stage in ('조별리그','8강','4강','3위결정전','결승')),
  division text check (division in ('1위부','2위부')),
  group_name text,
  home_team text not null,
  away_team text not null,
  home_score int check (home_score >= 0),   -- 공식 스코어. 비어 있으면 결과 미입력
  away_score int check (away_score >= 0),
  home_pk int,
  away_pk int,
  forfeit boolean not null default false,   -- 몰수. 공식 스코어는 3:0으로 넣는다
  original_home_score int,                  -- 몰수 전 실제 경기 스코어 (있을 때만)
  original_away_score int,
  excluded boolean not null default false,  -- 순위 계산에서 제외 (실격 등, 운영진 수동 판단)
  excluded_reason text,
  zdp_team text, zdp_number text, zdp_name text,   -- 경기별 수훈선수
  source_url text,
  note text,
  updated_by text,                     -- 마지막 수정자 (운영진 이메일, 자동 기록)
  updated_at timestamptz,              -- 마지막 수정 시각 (자동 기록)
  primary key (tournament_id, id),
  foreign key (tournament_id, home_team) references teams(tournament_id, name) on update cascade,
  foreign key (tournament_id, away_team) references teams(tournament_id, name) on update cascade
);

create table goals (
  id bigint generated always as identity primary key,
  tournament_id text not null,
  match_id text not null,
  team text not null,                  -- 골이 인정된 팀 (자책골이면 득을 본 팀)
  player text not null,
  goals int not null default 1 check (goals > 0),
  shirt_number text,
  minute text,
  own_goal boolean not null default false,  -- 자책골: 스코어엔 포함, 득점 순위에선 제외
  foreign key (tournament_id, match_id) references matches(tournament_id, id) on delete cascade on update cascade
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
  foreign key (tournament_id, match_id) references matches(tournament_id, id) on delete cascade on update cascade
);

-- 운영진 명단. 여기에 있는 계정만 쓰기 가능
create table admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text
);

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- 누가 언제 고쳤는지 경기 행에 한 줄로 남긴다 (득점·카드를 고쳐도 해당 경기에 기록)
create or replace function stamp_match() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.jwt() ->> 'email', new.updated_by, 'system');
  return new;
end $$;

create trigger matches_stamp before insert or update on matches
for each row execute function stamp_match();

create or replace function stamp_parent_match() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  r := coalesce(new, old);
  update matches set updated_at = now()
  where tournament_id = r.tournament_id and id = r.match_id;
  return null;
end $$;

create trigger goals_stamp after insert or update or delete on goals
for each row execute function stamp_parent_match();
create trigger cards_stamp after insert or update or delete on cards
for each row execute function stamp_parent_match();

-- 권한: 누구나 읽기(로그인 없음), 쓰기는 운영진만
-- 1) 표 접근 권한(grant). 최근 Supabase 프로젝트는 새 표를 자동 공개하지 않으므로 명시한다.
--    로컬 supabase start는 자동 공개라 이 누락이 안 잡혔다 → 먼저 전부 회수하고 필요한 것만 다시 준다.
revoke all on tournaments, teams, matches, goals, cards, admins from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on tournaments, teams, matches, goals, cards to anon, authenticated;
grant insert, update, delete on tournaments, teams, matches, goals, cards to authenticated;
grant select on admins to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function is_admin() to anon, authenticated;

-- 2) 행 단위 권한(RLS). 위 grant가 있어도 실제로 누가 쓸 수 있는지는 여기서 정한다.
alter table tournaments enable row level security;
alter table teams enable row level security;
alter table matches enable row level security;
alter table goals enable row level security;
alter table cards enable row level security;
alter table admins enable row level security;

create policy "public read" on tournaments for select using (true);
create policy "public read" on teams for select using (true);
create policy "public read" on matches for select using (true);
create policy "public read" on goals for select using (true);
create policy "public read" on cards for select using (true);
create policy "self read" on admins for select using (user_id = auth.uid());

create policy "admin write" on tournaments for all using (is_admin()) with check (is_admin());
create policy "admin write" on teams for all using (is_admin()) with check (is_admin());
create policy "admin write" on matches for all using (is_admin()) with check (is_admin());
create policy "admin write" on goals for all using (is_admin()) with check (is_admin());
create policy "admin write" on cards for all using (is_admin()) with check (is_admin());
