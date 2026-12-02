-- 여러 대회 지원 1단계: 대회별 주소(slug)·규칙·브랜딩, 대회별 운영진과 권한
-- 기존 데이터(19회, test)는 그대로 두고 칸만 더한다. 이 파일은 여러 번 실행해도 결과가 같다.
-- 실행: Supabase > SQL Editor에 전체를 붙여넣고 Run.

-- 1) 대회 정보 확장 ------------------------------------------------------------
alter table tournaments
  add column if not exists slug text,                         -- 주소 이름. /yonsei-19
  add column if not exists series text,                       -- 회차를 묶는 이름. '연세배'
  add column if not exists edition int,                       -- 회차. 19
  add column if not exists organizer text,                    -- 주최. 'FC연세'
  add column if not exists venue text,                        -- 장소
  add column if not exists status text not null default '준비',
  add column if not exists is_public boolean not null default true,  -- false면 그 대회 운영진만 본다
  add column if not exists listed boolean not null default true,     -- false면 주소로만 열리고 대회 목록엔 안 나온다
  add column if not exists rules jsonb not null default '{}'::jsonb,     -- 승점·순위 기준·몰수·진출 방식 (lib/rules.ts)
  add column if not exists branding jsonb not null default '{}'::jsonb,  -- 로고·색·주최 표기 (lib/branding.ts)
  add column if not exists created_at timestamptz not null default now();

update tournaments set slug = id where slug is null;
alter table tournaments alter column slug set not null;

do $$ begin
  alter table tournaments add constraint tournaments_slug_key unique (slug);
exception when duplicate_table or duplicate_object then null; end $$;
do $$ begin
  -- 영문 소문자·숫자·하이픈, 2~40자. 사이트의 고정 주소와 겹치는 이름은 막는다.
  alter table tournaments add constraint tournaments_slug_format check (
    slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'
    and slug not in ('admin','api','standings','bracket','scorers','login','new','about','static','assets')
  );
exception when duplicate_object then null; end $$;
do $$ begin
  alter table tournaments add constraint tournaments_status_check check (status in ('준비','진행','종료'));
exception when duplicate_object then null; end $$;

-- 19회: 지금 코드에 박혀 있던 규칙·브랜딩을 그대로 옮긴다 (화면은 바뀌지 않는다)
update tournaments set
  slug = 'yonsei-19', series = '연세배', edition = 19, organizer = 'FC연세',
  venue = '연세대학교 신촌캠퍼스 대운동장', status = '종료',
  rules = '{
    "format": "groups_knockout",
    "points": {"win": 3, "draw": 1, "loss": 0},
    "tiebreakers": ["points", "goal_diff", "goals_for", "fair_play", "manual"],
    "fairPlay": {"yellow": -1, "red": -3},
    "forfeit": {"winnerScore": 3, "loserScore": 0, "voidTeamRecord": false},
    "knockout": {"divisions": ["1위부", "2위부"], "extraTimeFromRound": "4강"}
  }'::jsonb,
  branding = '{
    "primary": "#0b1d3f",
    "secondary": "#12306a",
    "accent": "#c8a24a",
    "logo": "/fc-yonsei-mark-white.png",
    "favicon": "/fc-yonsei-mark-black.png",
    "organizerLabel": "FC YONSEI",
    "footerNote": "주최 FC연세 (연세대학교 중앙 축구동아리)",
    "source": "FC연세 공식 인스타그램 게시물·경기 기록지"
  }'::jsonb
where id = '19' and slug = '19';

-- 점검용 대회: 주소(/test)로는 열리지만 플랫폼 홈의 대회 목록에는 안 나온다
update tournaments set listed = false where id = 'test';

-- 2) 대회별 운영진 ------------------------------------------------------------
-- admins 표 = 플랫폼 관리자(모든 대회). tournament_admins = 대회 하나의 운영진.
create table if not exists tournament_admins (
  tournament_id text not null references tournaments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  email text,
  role text not null default 'editor' check (role in ('owner', 'editor')),  -- owner: 대표 운영진(설정·초대), editor: 결과 입력
  created_at timestamptz not null default now(),
  primary key (tournament_id, user_id)
);

create or replace function is_platform_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

-- 예전 이름. 이제 '플랫폼 관리자'라는 뜻으로만 남긴다
create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select is_platform_admin();
$$;

create or replace function is_tournament_admin(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_platform_admin()
      or exists (select 1 from tournament_admins where tournament_id = t and user_id = auth.uid());
$$;

create or replace function is_tournament_owner(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select is_platform_admin()
      or exists (select 1 from tournament_admins where tournament_id = t and user_id = auth.uid() and role = 'owner');
$$;

-- 공개 대회이거나, 비공개라도 그 대회 운영진이면 볼 수 있다
create or replace function tournament_visible(t text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tournaments where id = t and is_public) or is_tournament_admin(t);
$$;

-- 로그인한 사람이 고칠 수 있는 대회 목록 (운영진 화면의 대회 선택용)
create or replace function my_tournaments()
returns table (id text, slug text, name text, role text)
language sql stable security definer set search_path = public as $$
  select t.id, t.slug, t.name,
         case when is_platform_admin() then 'platform' else ta.role end
  from tournaments t
  left join tournament_admins ta on ta.tournament_id = t.id and ta.user_id = auth.uid()
  where auth.uid() is not null and (is_platform_admin() or ta.user_id is not null)
  order by t.created_at desc, t.id;
$$;

grant execute on function is_platform_admin(), is_admin(), is_tournament_admin(text), is_tournament_owner(text),
  tournament_visible(text) to anon, authenticated;
revoke all on function my_tournaments() from public, anon;
grant execute on function my_tournaments() to authenticated;

-- 3) 권한(RLS) 다시 걸기 ----------------------------------------------------
-- 읽기: 공개 대회는 누구나. 쓰기: 그 대회 운영진만 (다른 대회는 못 고친다).
drop policy if exists "public read" on tournaments;
drop policy if exists "admin write" on tournaments;
drop policy if exists "owner update" on tournaments;
drop policy if exists "platform insert" on tournaments;
drop policy if exists "platform delete" on tournaments;
create policy "public read" on tournaments for select using (is_public or is_tournament_admin(id));
create policy "owner update" on tournaments for update using (is_tournament_owner(id)) with check (is_tournament_owner(id));
create policy "platform insert" on tournaments for insert with check (is_platform_admin());
create policy "platform delete" on tournaments for delete using (is_platform_admin());

do $$
declare tbl text;
begin
  foreach tbl in array array['teams', 'matches', 'goals', 'cards'] loop
    execute format('drop policy if exists "public read" on %I', tbl);
    execute format('drop policy if exists "admin write" on %I', tbl);
    execute format('drop policy if exists "tournament admin write" on %I', tbl);
    execute format('create policy "public read" on %I for select using (tournament_visible(tournament_id))', tbl);
    execute format('create policy "tournament admin write" on %I for all using (is_tournament_admin(tournament_id)) with check (is_tournament_admin(tournament_id))', tbl);
  end loop;
end $$;

drop policy if exists "admin read" on audit_logs;
drop policy if exists "tournament admin read" on audit_logs;
create policy "tournament admin read" on audit_logs for select using (is_tournament_admin(tournament_id));

-- 운영진 이메일은 그 대회 운영진만 본다
create or replace function match_editors(t text)
returns table (id text, updated_by text) language sql stable security definer set search_path = public as $$
  select m.id, m.updated_by from matches m where m.tournament_id = t and is_tournament_admin(t)
$$;

-- tournament_admins 자체의 권한: 본인 행과, 그 대회 대표 운영진은 명단을 본다.
-- 추가·삭제는 플랫폼 관리자, 또는 대표 운영진이 일반 운영진(editor)만.
alter table tournament_admins enable row level security;
revoke all on tournament_admins from anon, authenticated;
grant select, insert, update, delete on tournament_admins to authenticated;
drop policy if exists "read" on tournament_admins;
drop policy if exists "write" on tournament_admins;
create policy "read" on tournament_admins for select
  using (user_id = auth.uid() or is_tournament_owner(tournament_id));
create policy "write" on tournament_admins for all
  using (is_platform_admin() or (is_tournament_owner(tournament_id) and role = 'editor'))
  with check (is_platform_admin() or (is_tournament_owner(tournament_id) and role = 'editor'));
