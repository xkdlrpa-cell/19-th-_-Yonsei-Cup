-- 3단계: 정정 이력
-- 이미 결과가 확정된 경기를 다시 확정해서 실제 기록이 바뀌면 '정정 1건'으로 묶는다.
--  · 묶음 번호(correction_id): 확정 함수가 만들어 트랜잭션 설정값에 두고, 이력 트리거가 그 번호를 같이 남긴다.
--  · 정정 요약(corrections): 같은 트랜잭션에서 그 번호의 이력 줄로 만든다. 기록 변경·이력·요약은 함께 저장되거나 함께 취소된다.
--  · 공개용: 경기·사유 분류·바뀐 내용(경고·퇴장은 선수 이름 없이)·날짜만. 고친 사람 메일·내부 메모는 운영진만 본다.
--  · 변경 없는 재확정은 정정이 아니고 사유도 묻지 않는다.
--  · 확정 화면이 아닌 직접 SQL 수정은 이력(audit_logs)에 correction_id 없이 남는다. 공식 기록을 고칠 때는 SQL에서도 confirm_match_draft를 부른다.

alter table audit_logs add column if not exists correction_id uuid;
create index if not exists audit_logs_correction on audit_logs (correction_id) where correction_id is not null;

create table if not exists corrections (
  id uuid primary key,                         -- = audit_logs.correction_id
  tournament_id text not null,
  match_id text not null,
  category text not null check (category in ('기록 누락', '오입력', '기록지 대조', '기타')),
  memo text,                                   -- 운영진 내부 메모 (공개 안 함)
  lines jsonb not null,                        -- 공개용 바뀐 내용 (문장 목록)
  admin_lines jsonb not null,                  -- 운영진용 (경고·퇴장 선수 이름 포함)
  created_by text not null,
  created_at timestamptz not null default now(),
  foreign key (tournament_id, match_id) references matches (tournament_id, id) on delete cascade
);
create index if not exists corrections_match on corrections (tournament_id, match_id, created_at desc);
alter table corrections enable row level security;
revoke all on corrections from anon, authenticated;
grant select on corrections to authenticated;
drop policy if exists "admin read" on corrections;
create policy "admin read" on corrections for select using (is_tournament_admin(tournament_id));

-- 이력 트리거: 묶음 번호를 같이 남기고, 경기별 수훈선수 변경도 기록한다
create or replace function current_correction_id() returns uuid
language sql stable as $$ select nullif(current_setting('roundlog.correction_id', true), '')::uuid $$;

create or replace function log_match_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  keys text[] := array['home_score','away_score','home_pk','away_pk','forfeit',
                       'original_home_score','original_away_score','excluded','excluded_reason',
                       'zdp_team','zdp_number','zdp_name'];
  b jsonb := '{}'; a jsonb := '{}'; k text;
begin
  foreach k in array keys loop
    if (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k) then
      b := b || jsonb_build_object(k, to_jsonb(old) -> k);
      a := a || jsonb_build_object(k, to_jsonb(new) -> k);
    end if;
  end loop;
  if b <> '{}' then
    insert into audit_logs (tournament_id, match_id, table_name, action, before, after, reason, changed_by, correction_id)
    values (new.tournament_id, new.id, 'matches', 'update', b, a, new.edit_reason,
            coalesce(auth.jwt() ->> 'email', current_user), current_correction_id());
  end if;
  return null;
end $$;

create or replace function log_record_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; why text;
begin
  r := coalesce(new, old);
  select edit_reason into why from matches where tournament_id = r.tournament_id and id = r.match_id;
  insert into audit_logs (tournament_id, match_id, table_name, action, before, after, reason, changed_by, correction_id)
  values (r.tournament_id, r.match_id, tg_table_name, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) - 'tournament_id' end,
          case when tg_op <> 'DELETE' then to_jsonb(new) - 'tournament_id' end,
          why,
          coalesce(auth.jwt() ->> 'email', current_user), current_correction_id());
  return null;
end $$;

-- 득점 한 줄을 사람이 읽는 말로: "25' 7 홍길동 (A팀)"
create or replace function describe_goal(g jsonb) returns text
language sql immutable as $$
  select concat_ws(' ',
    case when coalesce(g->>'minute', '') = '' then null
         when g->>'minute' ~ '^\d+(\s*\+\s*\d+)?$' then (g->>'minute') || ''''
         else g->>'minute' end,
    nullif(g->>'shirt_number', ''),
    g->>'player',
    case when coalesce((g->>'goals')::int, 1) > 1 then '×' || (g->>'goals') end,
    case when coalesce((g->>'own_goal')::boolean, false) then '(자책골)' end,
    '(' || (g->>'team') || ')')
$$;
create or replace function describe_assist(g jsonb) returns text
language sql immutable as $$
  select case when coalesce(g->>'assist', '') = '' then '없음'
              else concat_ws(' ', nullif(g->>'assist_number', ''), g->>'assist') end
$$;

-- 정정 1건 기록. 그 번호로 실제 이력 줄이 있을 때만 만든다(직접 불러도 가짜 정정은 못 만든다).
create or replace function record_correction(t text, m text, cid uuid, p_category text, p_memo text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  l record;
  pub text[] := '{}';
  adm text[] := '{}';
  sb jsonb; sa jsonb; txt text; who text;
begin
  if not is_tournament_admin(t) then
    raise exception '이 대회의 운영진만 정정할 수 있습니다.' using errcode = '42501';
  end if;
  if exists (select 1 from corrections where id = cid) then
    raise exception '이미 기록된 정정입니다.';
  end if;
  if not exists (select 1 from audit_logs where correction_id = cid and tournament_id = t and match_id = m) then
    return null;  -- 바뀐 것이 없으면 정정이 아니다
  end if;
  if exists (select 1 from audit_logs where correction_id = cid and (tournament_id <> t or match_id <> m)) then
    raise exception '다른 경기의 이력이 섞여 있습니다.';
  end if;

  for l in select * from audit_logs where correction_id = cid order by id loop
    if l.table_name = 'matches' then
      sb := l.before; sa := l.after;
      if sb ? 'home_score' or sb ? 'away_score' then
        -- before에 없는 쪽은 바뀌지 않은 값이므로 지금 값과 같다
        select format('스코어 %s:%s → %s:%s',
          coalesce(sb->>'home_score', mm.home_score::text), coalesce(sb->>'away_score', mm.away_score::text),
          mm.home_score, mm.away_score) into txt
        from matches mm where mm.tournament_id = t and mm.id = m;
        pub := pub || txt; adm := adm || txt;
      end if;
      if sb ? 'home_pk' or sb ? 'away_pk' then
        txt := case when sa->>'home_pk' is null and sa ? 'home_pk' then '승부차기 기록 삭제'
                    else '승부차기 기록 변경' end;
        pub := pub || txt; adm := adm || txt;
      end if;
      if sb ? 'forfeit' then
        txt := case when (sa->>'forfeit')::boolean then '몰수 경기로 처리' else '몰수 처리 취소' end;
        pub := pub || txt; adm := adm || txt;
      end if;
      if sb ? 'excluded' then
        txt := case when (sa->>'excluded')::boolean then '순위 계산에서 제외' else '순위 계산 제외 취소' end;
        pub := pub || txt; adm := adm || txt;
      end if;
      if sb ? 'zdp_name' or sb ? 'zdp_team' or sb ? 'zdp_number' then
        txt := '경기 수훈선수(MOM) 변경';
        pub := pub || txt; adm := adm || txt;
      end if;
    elsif l.table_name = 'goals' then
      if l.action = 'insert' then
        txt := '득점 추가: ' || describe_goal(l.after);
        pub := pub || txt; adm := adm || txt;
      elsif l.action = 'delete' then
        txt := '득점 삭제: ' || describe_goal(l.before);
        pub := pub || txt; adm := adm || txt;
      else
        if (l.before - 'assist' - 'assist_number' - 'player_id') is distinct from (l.after - 'assist' - 'assist_number' - 'player_id') then
          txt := '득점 수정: ' || describe_goal(l.before) || ' → ' || describe_goal(l.after);
          pub := pub || txt; adm := adm || txt;
        end if;
        if (l.before->>'assist', l.before->>'assist_number') is distinct from (l.after->>'assist', l.after->>'assist_number') then
          txt := case when coalesce(l.before->>'assist', '') = '' then '도움 추가: ' || describe_goal(l.after) || ' ← ' || describe_assist(l.after)
                      when coalesce(l.after->>'assist', '') = '' then '도움 삭제: ' || describe_goal(l.after) || ' (기존 ' || describe_assist(l.before) || ')'
                      else '도움 수정: ' || describe_goal(l.after) || ' ← ' || describe_assist(l.before) || ' → ' || describe_assist(l.after) end;
          pub := pub || txt; adm := adm || txt;
        end if;
      end if;
    elsif l.table_name = 'cards' then
      sb := coalesce(l.after, l.before);
      who := concat_ws(' ', nullif(sb->>'shirt_number', ''), sb->>'player');
      txt := (sb->>'card') || ' 기록 ' || case l.action when 'insert' then '추가' when 'delete' then '삭제' else '수정' end;
      pub := pub || (txt || ' (' || (sb->>'team') || ')');
      adm := adm || (txt || ': ' || coalesce(nullif(who, ''), '이름 없음') || ' (' || (sb->>'team') || ')'
                     || case when l.action = 'update' then ' — 이전 ' || (l.before->>'card') || ' ' || coalesce(l.before->>'player', '') else '' end);
    end if;
  end loop;

  if cardinality(pub) = 0 then
    -- 이름 연결(player_id)처럼 사람이 볼 변화가 없는 줄만 바뀐 경우
    return null;
  end if;

  insert into corrections (id, tournament_id, match_id, category, memo, lines, admin_lines, created_by)
  values (cid, t, m, p_category, nullif(btrim(coalesce(p_memo, '')), ''), to_jsonb(pub), to_jsonb(adm),
          coalesce(auth.jwt() ->> 'email', current_user));
  return jsonb_build_object('id', cid, 'category', p_category, 'lines', to_jsonb(pub));
end $$;
revoke all on function record_correction(text, text, uuid, text, text) from public, anon;
grant execute on function record_correction(text, text, uuid, text, text) to authenticated;

-- 공개용 정정 목록: 그 대회를 볼 수 있는 사람만, 대회 설정에서 끄면 빈 목록. 메일·내부 메모는 내보내지 않는다.
create or replace function public_corrections(t text)
returns table (match_id text, category text, lines jsonb, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select c.match_id, c.category, c.lines, c.created_at
  from corrections c join tournaments tt on tt.id = c.tournament_id
  where c.tournament_id = t and tournament_visible(t)
    and coalesce(tt.rules -> 'corrections' ->> 'public', 'true') <> 'false'
  order by c.created_at desc
$$;
revoke all on function public_corrections(text) from public;
grant execute on function public_corrections(text) to anon, authenticated;

-- 확정 함수: 정정 묶음 번호, 변경 없는 재확정 허용, 정정이면 사유 분류 필수
drop function if exists confirm_match_draft(text, text, jsonb, timestamptz, text, int);
create or replace function confirm_match_draft(t text, m text, p jsonb, p_base timestamptz, p_reason text, p_rev int, p_category text default null)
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
  cid uuid := gen_random_uuid();
  cat text;
  corr jsonb;
  changed boolean;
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
  cat := nullif(btrim(coalesce(p_category, '')), '');
  if cat is null and coalesce(btrim(p_reason), '') <> '' then cat := '기타'; end if;
  if cat is not null and cat not in ('기록 누락', '오입력', '기록지 대조', '기타') then
    raise exception '정정 사유 분류가 올바르지 않습니다: %', cat;
  end if;
  if had_result then
    perform set_config('roundlog.correction_id', cid::text, true);
  end if;

  if hs is null or aw is null or hs < 0 or aw < 0 then
    raise exception '스코어를 넣어 주세요.';
  end if;
  if fo and not ((hs = 3 and aw = 0) or (hs = 0 and aw = 3)) then
    raise exception '몰수 경기의 공식 스코어는 3:0입니다.';
  end if;

  select x->>'team' into bad from (
    select x from jsonb_array_elements(coalesce(p->'goals', '[]')) x
    union all select x from jsonb_array_elements(coalesce(p->'cards', '[]')) x
  ) r(x)
  where (x->>'team') is null or (x->>'team') not in (cur.home_team, cur.away_team) limit 1;
  if found then raise exception '이 경기 팀이 아닌 기록이 있습니다: %', coalesce(bad, '(팀 없음)'); end if;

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

  if not fo then
    select coalesce(sum(case when x->>'team' = cur.home_team then coalesce((x->>'goals')::int, 1) end), 0),
           coalesce(sum(case when x->>'team' = cur.away_team then coalesce((x->>'goals')::int, 1) end), 0)
      into gh, ga
    from jsonb_array_elements(coalesce(p->'goals', '[]')) x;
    if gh <> hs or ga <> aw then
      raise exception '득점 기록 합(% : %)이 스코어(% : %)와 다릅니다.', gh, ga, hs, aw;
    end if;
  end if;

  update matches set
    home_score = hs, away_score = aw,
    home_pk = (p->>'home_pk')::int, away_pk = (p->>'away_pk')::int,
    forfeit = fo,
    original_home_score = case when fo then (p->>'original_home_score')::int end,
    original_away_score = case when fo then (p->>'original_away_score')::int end,
    zdp_team = nullif(p->>'zdp_team', ''), zdp_number = nullif(p->>'zdp_number', ''), zdp_name = nullif(p->>'zdp_name', ''),
    note = case when p ? 'note' then nullif(p->>'note', '') else note end,
    edit_reason = case when cat is null then null else concat_ws(' · ', cat, nullif(btrim(coalesce(p_reason, '')), '')) end
  where tournament_id = t and id = m;

  insert into players (tournament_id, team, name, shirt_number)
  select t, x->>'team', btrim(x->>'name'), nullif(x->>'shirt_number', '')
  from jsonb_array_elements(coalesce(p->'new_players', '[]')) x
  where x->>'team' in (cur.home_team, cur.away_team) and coalesce(btrim(x->>'name'), '') <> ''
  on conflict do nothing;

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

  -- 선수 ID 연결은 정정 묶음 밖에서 (사람이 볼 변화가 아니다)
  perform set_config('roundlog.correction_id', '', true);
  update goals g set player_id = pl.id from players pl
  where g.tournament_id = t and g.match_id = m and g.player_id is null and not g.own_goal
    and pl.tournament_id = t and pl.team = g.team and pl.name = g.player and coalesce(pl.shirt_number, '') = coalesce(g.shirt_number, '');
  update cards c set player_id = pl.id from players pl
  where c.tournament_id = t and c.match_id = m and c.player_id is null
    and pl.tournament_id = t and pl.team = c.team and pl.name = c.player and coalesce(pl.shirt_number, '') = coalesce(c.shirt_number, '');

  -- 정정이면: 실제로 바뀐 게 있을 때만 사유 분류를 요구하고 정정 1건을 남긴다 (실패하면 위의 모든 변경이 취소된다)
  if had_result then
    changed := exists (select 1 from audit_logs where correction_id = cid);
    if changed and cat is null then
      raise exception '이미 결과가 있는 경기를 고치려면 수정 사유가 필요합니다.';
    end if;
    if changed then
      corr := record_correction(t, m, cid, cat, p_reason);
    end if;
  end if;

  update matches set edit_reason = null where tournament_id = t and id = m;

  update match_drafts set status = 'confirmed', rev = greatest(rev, coalesce(p_rev, 0)), updated_at = now()
  where tournament_id = t and match_id = m;

  select updated_at into new_version from matches where tournament_id = t and id = m;
  return json_build_object('ok', true, 'version', new_version, 'corrected', corr is not null, 'correction', corr);
end $$;
revoke all on function confirm_match_draft(text, text, jsonb, timestamptz, text, int, text) from public, anon;
grant execute on function confirm_match_draft(text, text, jsonb, timestamptz, text, int, text) to authenticated;

-- 시연용 대회 초기화(reset_demo_tournament)는 경기를 지우므로 정정 기록도 외래키로 같이 지워진다.
