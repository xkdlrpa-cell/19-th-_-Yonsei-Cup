-- 2단계: 모바일 결과 입력 (임시 저장 → 종이와 대조 → 한 번에 확정)
-- 1) match_drafts: 입력 중인 값. 운영진만 보고 공개 화면에는 안 나온다.
-- 2) save_match_draft: 늦게 도착한 옛 저장 요청이 새 값을 덮지 못하게 rev(저장 번호)로 막는다.
-- 3) confirm_match_draft: 스코어·득점·카드·MOM을 한 트랜잭션에서 반영. 전부 성공하거나 전부 취소.
--    - 시작할 때 본 경기 버전(updated_at)과 지금 버전이 다르면 거절(다른 운영진이 먼저 고침 / 같은 요청이 두 번 옴).
--    - 득점·카드는 바뀐 행만 고친다(지우고 다시 넣지 않음) → 변경 이력에 실제 바뀐 것만 남는다.
-- 4) 시연용 대회: tournaments.is_demo 가 true인 대회만 reset_demo_tournament 로 원본에서 다시 복사할 수 있다.
-- 여러 번 실행해도 결과가 같다. 실행: Supabase > SQL Editor에 전체를 붙여넣고 Run.

-- 1) 임시 저장 -----------------------------------------------------------------
create table if not exists match_drafts (
  tournament_id text not null,
  match_id text not null,
  data jsonb not null default '{}',
  base_version timestamptz,              -- 입력을 시작할 때 본 경기의 updated_at
  rev int not null default 0,            -- 저장 번호. 더 큰 번호만 받는다
  status text not null default 'draft' check (status in ('draft', 'confirmed')),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (tournament_id, match_id),
  foreign key (tournament_id, match_id) references matches(tournament_id, id) on delete cascade on update cascade
);

alter table match_drafts enable row level security;
revoke all on match_drafts from anon, authenticated;
grant select, update on match_drafts to authenticated;   -- 새로 쓰기는 save_match_draft로, update는 확정 표시용
drop policy if exists "admin read" on match_drafts;
drop policy if exists "admin update" on match_drafts;
create policy "admin read" on match_drafts for select using (is_tournament_admin(tournament_id));
create policy "admin update" on match_drafts for update using (is_tournament_admin(tournament_id)) with check (is_tournament_admin(tournament_id));

create or replace function save_match_draft(t text, m text, p_data jsonb, p_base timestamptz, p_rev int)
returns json language plpgsql security definer set search_path = public as $$
declare cur match_drafts; who text := coalesce(auth.jwt() ->> 'email', 'system');
begin
  if not is_tournament_admin(t) then
    raise exception '이 대회의 운영진만 저장할 수 있습니다.' using errcode = '42501';
  end if;
  if not exists (select 1 from matches where tournament_id = t and id = m) then
    raise exception '없는 경기입니다: %', m;
  end if;
  select * into cur from match_drafts where tournament_id = t and match_id = m for update;
  if found and cur.rev >= p_rev then
    -- 옛 요청(또는 이미 확정된 번호). 저장하지 않고 서버의 현재 번호를 알려 준다
    return json_build_object('saved', false, 'rev', cur.rev, 'status', cur.status, 'updated_by', cur.updated_by, 'updated_at', cur.updated_at);
  end if;
  insert into match_drafts as d (tournament_id, match_id, data, base_version, rev, status, updated_by, updated_at)
  values (t, m, coalesce(p_data, '{}'), p_base, p_rev, 'draft', who, now())
  on conflict (tournament_id, match_id) do update
    set data = excluded.data, base_version = excluded.base_version, rev = excluded.rev,
        status = 'draft', updated_by = excluded.updated_by, updated_at = excluded.updated_at;
  return json_build_object('saved', true, 'rev', p_rev, 'status', 'draft', 'updated_by', who, 'updated_at', now());
end $$;
revoke all on function save_match_draft(text, text, jsonb, timestamptz, int) from public, anon;
grant execute on function save_match_draft(text, text, jsonb, timestamptz, int) to authenticated;

-- 2) 확정 ----------------------------------------------------------------------
-- p 모양:
-- { home_score, away_score, home_pk, away_pk, forfeit, original_home_score, original_away_score,
--   zdp_team, zdp_number, zdp_name, note,
--   goals: [{id?, team, player, goals, shirt_number, minute, own_goal, assist, assist_number}],
--   cards: [{id?, team, player, shirt_number, card, minute}],
--   new_players: [{team, name, shirt_number}] }   -- 확정하면서 명단에 추가할 선수(운영진이 확인한 것만)
create or replace function confirm_match_draft(t text, m text, p jsonb, p_base timestamptz, p_reason text, p_rev int)
returns json language plpgsql set search_path = public as $$
declare
  cur record;   -- 공개 열만 읽는다 (updated_by·edit_reason은 열 권한이 없음)
  had_result boolean;
  hs int := (p->>'home_score')::int;
  aw int := (p->>'away_score')::int;
  fo boolean := coalesce((p->>'forfeit')::boolean, false);
  bad text;
  gh int; ga int;
  new_version timestamptz;
begin
  if not is_tournament_admin(t) then
    raise exception '이 대회의 운영진만 확정할 수 있습니다.' using errcode = '42501';
  end if;

  select id, home_team, away_team, home_score, updated_at into cur from matches where tournament_id = t and id = m for update;
  if not found then raise exception '없는 경기입니다: %', m; end if;
  if cur.updated_at is distinct from p_base then
    raise exception '다른 곳에서 이 경기가 먼저 바뀌었습니다. 새로고침해서 최신 기록을 확인해 주세요.' using errcode = '40001';
  end if;

  had_result := cur.home_score is not null;
  if had_result and coalesce(btrim(p_reason), '') = '' then
    raise exception '이미 결과가 있는 경기를 고치려면 수정 사유가 필요합니다.';
  end if;
  if hs is null or aw is null or hs < 0 or aw < 0 then
    raise exception '스코어를 넣어 주세요.';
  end if;
  if fo and not ((hs = 3 and aw = 0) or (hs = 0 and aw = 3)) then
    raise exception '몰수 경기의 공식 스코어는 3:0입니다.';
  end if;

  -- 득점·카드 행의 팀이 이 경기 팀인지
  select x->>'team' into bad from (
    select x from jsonb_array_elements(coalesce(p->'goals', '[]')) x
    union all select x from jsonb_array_elements(coalesce(p->'cards', '[]')) x
  ) r(x)
  where (x->>'team') is null or (x->>'team') not in (cur.home_team, cur.away_team) limit 1;
  if found then raise exception '이 경기 팀이 아닌 기록이 있습니다: %', coalesce(bad, '(팀 없음)'); end if;

  -- 다른 경기의 득점·카드 행 번호를 가져와 고치지 못하게
  if exists (
    select 1 from jsonb_array_elements(coalesce(p->'goals', '[]')) x
    where x ? 'id' and x->>'id' is not null
      and not exists (select 1 from goals g where g.id = (x->>'id')::bigint and g.tournament_id = t and g.match_id = m))
  or exists (
    select 1 from jsonb_array_elements(coalesce(p->'cards', '[]')) x
    where x ? 'id' and x->>'id' is not null
      and not exists (select 1 from cards c where c.id = (x->>'id')::bigint and c.tournament_id = t and c.match_id = m)) then
    raise exception '다른 경기의 기록 번호가 섞여 있습니다.';
  end if;

  -- 득점 합 = 스코어 (몰수는 개인 기록을 따로 다루므로 검사하지 않는다)
  if not fo then
    select coalesce(sum(case when x->>'team' = cur.home_team then coalesce((x->>'goals')::int, 1) end), 0),
           coalesce(sum(case when x->>'team' = cur.away_team then coalesce((x->>'goals')::int, 1) end), 0)
      into gh, ga
    from jsonb_array_elements(coalesce(p->'goals', '[]')) x;
    if gh <> hs or ga <> aw then
      raise exception '득점 기록 합(% : %)이 스코어(% : %)와 다릅니다.', gh, ga, hs, aw;
    end if;
  end if;

  -- 경기 행
  update matches set
    home_score = hs, away_score = aw,
    home_pk = (p->>'home_pk')::int, away_pk = (p->>'away_pk')::int,
    forfeit = fo,
    original_home_score = case when fo then (p->>'original_home_score')::int end,
    original_away_score = case when fo then (p->>'original_away_score')::int end,
    zdp_team = nullif(p->>'zdp_team', ''), zdp_number = nullif(p->>'zdp_number', ''), zdp_name = nullif(p->>'zdp_name', ''),
    note = case when p ? 'note' then nullif(p->>'note', '') else note end,
    edit_reason = nullif(btrim(coalesce(p_reason, '')), '')
  where tournament_id = t and id = m;

  -- 명단 추가 (운영진이 확인한 새 선수만)
  insert into players (tournament_id, team, name, shirt_number)
  select t, x->>'team', btrim(x->>'name'), nullif(x->>'shirt_number', '')
  from jsonb_array_elements(coalesce(p->'new_players', '[]')) x
  where x->>'team' in (cur.home_team, cur.away_team) and coalesce(btrim(x->>'name'), '') <> ''
  on conflict do nothing;

  -- 득점: 없어진 행 삭제 → 바뀐 행만 수정 → 새 행 추가
  delete from goals g where g.tournament_id = t and g.match_id = m
    and g.id not in (select (x->>'id')::bigint from jsonb_array_elements(coalesce(p->'goals', '[]')) x where x->>'id' is not null);
  update goals g set
    team = x->>'team', player = btrim(x->>'player'), goals = coalesce((x->>'goals')::int, 1),
    shirt_number = nullif(x->>'shirt_number', ''), minute = nullif(x->>'minute', ''),
    own_goal = coalesce((x->>'own_goal')::boolean, false),
    assist = nullif(x->>'assist', ''), assist_number = nullif(x->>'assist_number', '')
  from jsonb_array_elements(coalesce(p->'goals', '[]')) x
  where x->>'id' is not null and g.id = (x->>'id')::bigint and g.tournament_id = t and g.match_id = m
    and (g.team, g.player, g.goals, g.shirt_number, g.minute, g.own_goal, g.assist, g.assist_number)
        is distinct from (x->>'team', btrim(x->>'player'), coalesce((x->>'goals')::int, 1), nullif(x->>'shirt_number', ''),
                          nullif(x->>'minute', ''), coalesce((x->>'own_goal')::boolean, false), nullif(x->>'assist', ''), nullif(x->>'assist_number', ''));
  insert into goals (tournament_id, match_id, team, player, goals, shirt_number, minute, own_goal, assist, assist_number)
  select t, m, x->>'team', btrim(x->>'player'), coalesce((x->>'goals')::int, 1), nullif(x->>'shirt_number', ''),
         nullif(x->>'minute', ''), coalesce((x->>'own_goal')::boolean, false), nullif(x->>'assist', ''), nullif(x->>'assist_number', '')
  from jsonb_array_elements(coalesce(p->'goals', '[]')) x
  where x->>'id' is null;

  -- 카드도 같은 방식
  delete from cards c where c.tournament_id = t and c.match_id = m
    and c.id not in (select (x->>'id')::bigint from jsonb_array_elements(coalesce(p->'cards', '[]')) x where x->>'id' is not null);
  update cards c set
    team = x->>'team', player = nullif(btrim(coalesce(x->>'player', '')), ''), shirt_number = nullif(x->>'shirt_number', ''),
    card = x->>'card', minute = nullif(x->>'minute', '')
  from jsonb_array_elements(coalesce(p->'cards', '[]')) x
  where x->>'id' is not null and c.id = (x->>'id')::bigint and c.tournament_id = t and c.match_id = m
    and (c.team, c.player, c.shirt_number, c.card, c.minute)
        is distinct from (x->>'team', nullif(btrim(coalesce(x->>'player', '')), ''), nullif(x->>'shirt_number', ''), x->>'card', nullif(x->>'minute', ''));
  insert into cards (tournament_id, match_id, team, player, shirt_number, card, minute)
  select t, m, x->>'team', nullif(btrim(coalesce(x->>'player', '')), ''), nullif(x->>'shirt_number', ''), x->>'card', nullif(x->>'minute', '')
  from jsonb_array_elements(coalesce(p->'cards', '[]')) x
  where x->>'id' is null;

  -- 선수 ID 연결 (팀+배번+이름이 명단과 같을 때만)
  update goals g set player_id = pl.id from players pl
  where g.tournament_id = t and g.match_id = m and g.player_id is null and not g.own_goal
    and pl.tournament_id = t and pl.team = g.team and pl.name = g.player and coalesce(pl.shirt_number, '') = coalesce(g.shirt_number, '');
  update cards c set player_id = pl.id from players pl
  where c.tournament_id = t and c.match_id = m and c.player_id is null
    and pl.tournament_id = t and pl.team = c.team and pl.name = c.player and coalesce(pl.shirt_number, '') = coalesce(c.shirt_number, '');

  -- 사유는 이번 확정의 득점·카드 이력에 붙었으니 비워 둔다 (다음 수정에 옛 사유가 묻어가지 않게)
  update matches set edit_reason = null where tournament_id = t and id = m;

  -- 임시 저장본은 '확정됨'으로 (그 번호 이하의 늦은 저장 요청은 save_match_draft가 거절)
  update match_drafts set status = 'confirmed', rev = greatest(rev, coalesce(p_rev, 0)), updated_at = now()
  where tournament_id = t and match_id = m;

  select updated_at into new_version from matches where tournament_id = t and id = m;
  return json_build_object('ok', true, 'version', new_version, 'corrected', had_result);
end $$;
revoke all on function confirm_match_draft(text, text, jsonb, timestamptz, text, int) from public, anon;
grant execute on function confirm_match_draft(text, text, jsonb, timestamptz, text, int) to authenticated;

-- 3) 시연용 대회 ---------------------------------------------------------------
alter table tournaments
  add column if not exists is_demo boolean not null default false,
  add column if not exists demo_source text,            -- 복사해 올 원본 대회 id
  add column if not exists demo_blank text[] not null default '{}';  -- 초기화 때 결과를 비워 둘 경기(입력 시연용)

-- 원본 대회의 팀·선수·경기·득점·카드를 다시 복사하고, demo_blank 경기는 결과를 비운다. 변경 이력도 지운다.
-- is_demo 대회의 운영진만 실행할 수 있다. 실제 대회에는 절대 작동하지 않는다.
create or replace function reset_demo_tournament(t text) returns json
language plpgsql security definer set search_path = public as $$
declare src text; blanks text[]; n int;
begin
  select demo_source, demo_blank into src, blanks from tournaments where id = t and is_demo;
  if not found then raise exception '시연용 대회가 아닙니다: %', t; end if;
  if not is_tournament_admin(t) then raise exception '이 대회의 운영진만 초기화할 수 있습니다.' using errcode = '42501'; end if;
  if src is null or src = t or not exists (select 1 from tournaments where id = src) then
    raise exception '원본 대회가 없습니다.';
  end if;

  delete from matches where tournament_id = t;        -- 득점·카드·임시 저장본은 따라 지워진다
  insert into teams (tournament_id, name, group_name, affiliation)
    select t, name, group_name, affiliation from teams where tournament_id = src on conflict do nothing;
  insert into players (tournament_id, team, name, shirt_number, aliases)
    select t, team, name, shirt_number, aliases from players where tournament_id = src on conflict do nothing;
  insert into matches (tournament_id, id, match_date, match_time, stage, stage_type, round, venue, division, group_name,
                       home_team, away_team, home_score, away_score, home_pk, away_pk, forfeit,
                       original_home_score, original_away_score, excluded, excluded_reason, zdp_team, zdp_number, zdp_name, source_url, note)
    select t, id, match_date, match_time, stage, stage_type, round, venue, division, group_name,
           home_team, away_team, home_score, away_score, home_pk, away_pk, forfeit,
           original_home_score, original_away_score, excluded, excluded_reason, zdp_team, zdp_number, zdp_name, source_url, note
    from matches where tournament_id = src;
  get diagnostics n = row_count;
  insert into goals (tournament_id, match_id, team, player, goals, shirt_number, minute, own_goal, assist, assist_number)
    select t, match_id, team, player, goals, shirt_number, minute, own_goal, assist, assist_number
    from goals where tournament_id = src and not (match_id = any(blanks)) order by id;
  insert into cards (tournament_id, match_id, team, player, shirt_number, card, minute)
    select t, match_id, team, player, shirt_number, card, minute
    from cards where tournament_id = src and not (match_id = any(blanks)) order by id;
  update matches set home_score = null, away_score = null, home_pk = null, away_pk = null, forfeit = false,
                     original_home_score = null, original_away_score = null, zdp_team = null, zdp_number = null, zdp_name = null
  where tournament_id = t and id = any(blanks);
  -- 복사 과정에서 쌓인 이력과 예전 시연 이력을 지운다 (시연용 대회만)
  delete from audit_logs where tournament_id = t;
  return json_build_object('matches', n, 'blank', coalesce(array_length(blanks, 1), 0));
end $$;
revoke all on function reset_demo_tournament(text) from public, anon;
grant execute on function reset_demo_tournament(text) to authenticated;

-- 시연용 표시는 플랫폼 관리자만 바꿀 수 있다 (대표 운영진이 실제 대회를 시연용으로 바꿔 초기화하는 일 방지)
create or replace function guard_demo_flags() returns trigger language plpgsql as $$
begin
  if (new.is_demo, new.demo_source, new.demo_blank) is distinct from
     (case when tg_op = 'INSERT' then false else old.is_demo end,
      case when tg_op = 'INSERT' then null else old.demo_source end,
      case when tg_op = 'INSERT' then '{}'::text[] else old.demo_blank end)
     and current_user in ('anon', 'authenticated') and not is_platform_admin() then
    raise exception '시연용 대회 설정은 플랫폼 관리자만 바꿀 수 있습니다.' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists tournaments_guard_demo on tournaments;
create trigger tournaments_guard_demo before insert or update on tournaments
  for each row execute function guard_demo_flags();

-- 득점·카드 이력에도 수정 사유를 남긴다: 같은 트랜잭션에서 경기 행에 적힌 edit_reason을 가져온다
create or replace function log_record_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; why text;
begin
  r := coalesce(new, old);
  select edit_reason into why from matches where tournament_id = r.tournament_id and id = r.match_id;
  insert into audit_logs (tournament_id, match_id, table_name, action, before, after, reason, changed_by)
  values (r.tournament_id, r.match_id, tg_table_name, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) - 'tournament_id' end,
          case when tg_op <> 'DELETE' then to_jsonb(new) - 'tournament_id' end,
          why,
          coalesce(auth.jwt() ->> 'email', current_user));
  return null;
end $$;
