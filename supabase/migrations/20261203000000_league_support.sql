-- 풀리그 지원 1단계: 경기 유형·라운드, 선수 명단(선수 ID), 비공개 대회 열람자
-- 기존 데이터(19회, test)의 값은 바꾸지 않는다. 칸을 더하고, 연세배 전용 제약 하나(stage 5개 값)만 푼다.
-- 이 파일은 여러 번 실행해도 결과가 같다. 실행: Supabase > SQL Editor에 전체를 붙여넣고 Run.

-- 1) 경기 유형과 라운드 ------------------------------------------------------
-- stage      = 화면에 보이는 이름 ('조별리그', '8강', '3라운드', '승강 플레이오프')
-- stage_type = 계산이 보는 유형. group(조별) / knockout(토너먼트) / league(풀리그) / promotion(승강전·승강 PO)
-- round      = 풀리그 라운드 번호 (1부터). 조별·토너먼트는 비워 둔다
alter table matches
  add column if not exists stage_type text,
  add column if not exists round int,
  add column if not exists venue text;

update matches set stage_type = case when stage = '조별리그' then 'group' else 'knockout' end
where stage_type is null;

-- 유형을 안 적고 넣는 기존 입력(운영진 화면·seed)은 단계 이름으로 유형을 채운다
create or replace function fill_stage_type() returns trigger language plpgsql as $$
begin
  if new.stage_type is null then
    new.stage_type := case when new.stage = '조별리그' then 'group' else 'knockout' end;
  end if;
  return new;
end $$;
drop trigger if exists matches_fill_stage_type on matches;
create trigger matches_fill_stage_type before insert or update on matches
  for each row execute function fill_stage_type();

alter table matches alter column stage_type drop default;
alter table matches alter column stage_type set not null;

do $$ begin
  alter table matches add constraint matches_stage_type_check
    check (stage_type in ('group', 'knockout', 'league', 'promotion'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table matches add constraint matches_round_check check (round is null or round >= 1);
exception when duplicate_object then null; end $$;

-- 연세배 단계 이름 5개만 받던 제약을 푼다. 대신 유형별로 이름 규칙을 건다:
-- 조별·토너먼트는 지금까지 쓰던 이름만, 풀리그는 라운드 번호 필수.
alter table matches drop constraint if exists matches_stage_check;
do $$ begin
  alter table matches add constraint matches_stage_by_type_check check (
    (stage_type = 'group' and stage = '조별리그')
    or (stage_type = 'knockout' and stage in ('8강', '4강', '3위결정전', '결승', '16강', '32강'))
    or (stage_type = 'league' and round is not null and char_length(stage) between 1 and 20)
    or (stage_type = 'promotion' and char_length(stage) between 1 and 20)
  );
exception when duplicate_object then null; end $$;

-- 새 열도 공개 화면이 읽을 수 있게 (20261201020000_hide_staff_columns.sql 참고)
grant select (stage_type, round, venue) on matches to anon, authenticated;

-- 2) 선수 명단 --------------------------------------------------------------
-- 대회(시즌) 단위 선수 ID. 같은 사람을 시즌을 넘어 잇는 일은 나중 단계.
-- goals.player / cards.player 의 이름 글자는 그대로 둔다(기록지·게시물 원문). player_id는 비워도 된다.
create table if not exists players (
  id bigint generated always as identity primary key,
  tournament_id text not null references tournaments(id) on delete cascade,
  team text not null,
  name text not null,                         -- 대표 표기
  shirt_number text,
  aliases text[] not null default '{}',       -- 다른 표기(게시물마다 다르게 적힌 이름). 원문 보존용
  note text,
  created_at timestamptz not null default now(),
  unique (tournament_id, id),
  foreign key (tournament_id, team) references teams(tournament_id, name) on update cascade on delete cascade
);
create unique index if not exists players_team_number_name on players (tournament_id, team, coalesce(shirt_number, ''), name);

alter table goals
  add column if not exists player_id bigint,
  add column if not exists assist_player_id bigint;
alter table cards add column if not exists player_id bigint;

-- 다른 대회의 선수와 연결되지 않도록 (대회, 선수) 쌍으로 묶는다. 선수가 지워지면 연결만 끊는다.
do $$ begin
  alter table goals add constraint goals_player_fk foreign key (tournament_id, player_id)
    references players(tournament_id, id) on delete set null (player_id);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table goals add constraint goals_assist_player_fk foreign key (tournament_id, assist_player_id)
    references players(tournament_id, id) on delete set null (assist_player_id);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table cards add constraint cards_player_fk foreign key (tournament_id, player_id)
    references players(tournament_id, id) on delete set null (player_id);
exception when duplicate_object then null; end $$;

-- 3) 비공개 대회 열람자 ------------------------------------------------------
-- 운영진은 아니지만 비공개 대회를 볼 수 있는 계정 (시연 상대 등). 읽기만 한다.
create table if not exists tournament_viewers (
  tournament_id text not null references tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

-- 공개 대회, 그 대회 운영진, 그 대회 열람자만 본다
create or replace function tournament_visible(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tournaments where id = t and is_public)
      or is_tournament_admin(t)
      or exists (select 1 from tournament_viewers where tournament_id = t and user_id = auth.uid());
$$;

drop policy if exists "public read" on tournaments;
create policy "public read" on tournaments for select using (tournament_visible(id));

alter table tournament_viewers enable row level security;
revoke all on tournament_viewers from anon, authenticated;
grant select, insert, delete on tournament_viewers to authenticated;
drop policy if exists "read" on tournament_viewers;
drop policy if exists "write" on tournament_viewers;
create policy "read" on tournament_viewers for select
  using (user_id = auth.uid() or is_tournament_owner(tournament_id));
create policy "write" on tournament_viewers for all
  using (is_tournament_owner(tournament_id)) with check (is_tournament_owner(tournament_id));

-- players 권한: 다른 기록 표와 같다
alter table players enable row level security;
revoke all on players from anon, authenticated;
grant select on players to anon, authenticated;
grant insert, update, delete on players to authenticated;
drop policy if exists "public read" on players;
drop policy if exists "tournament admin write" on players;
create policy "public read" on players for select using (tournament_visible(tournament_id));
create policy "tournament admin write" on players for all
  using (is_tournament_admin(tournament_id)) with check (is_tournament_admin(tournament_id));
