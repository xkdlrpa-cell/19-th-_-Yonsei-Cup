-- 3단계: 변경 이력(감사 로그)
-- 순위·대진을 바꿀 수 있는 값(스코어, 승부차기, 몰수, 실제 스코어, 순위 제외)과 득점·카드가 바뀌면
-- 바뀌기 전 값과 바뀐 뒤 값을 자동으로 남긴다. 운영진 화면이 아닌 경로(SQL 직접 수정 등)로 고쳐도 남는다.
-- 이력은 운영진만 볼 수 있고, 누구도 화면/API로 쓰거나 고치거나 지울 수 없다.

alter table matches add column if not exists edit_reason text;  -- 운영진이 적는 수정 사유 (이력에 같이 남음)

create table audit_logs (
  id bigint generated always as identity primary key,
  tournament_id text not null,
  match_id text not null,
  table_name text not null,            -- 'matches' | 'goals' | 'cards'
  action text not null,                -- 'update' | 'insert' | 'delete'
  before jsonb,                        -- 바뀌기 전 값 (추가면 비어 있음)
  after jsonb,                         -- 바뀐 뒤 값 (삭제면 비어 있음)
  reason text,
  changed_by text not null,
  changed_at timestamptz not null default now()
);
create index audit_logs_match on audit_logs (tournament_id, match_id, changed_at desc);

create or replace function log_match_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  keys text[] := array['home_score','away_score','home_pk','away_pk','forfeit',
                       'original_home_score','original_away_score','excluded','excluded_reason'];
  b jsonb := '{}'; a jsonb := '{}'; k text;
begin
  foreach k in array keys loop
    if (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k) then
      b := b || jsonb_build_object(k, to_jsonb(old) -> k);
      a := a || jsonb_build_object(k, to_jsonb(new) -> k);
    end if;
  end loop;
  if b <> '{}' then
    insert into audit_logs (tournament_id, match_id, table_name, action, before, after, reason, changed_by)
    values (new.tournament_id, new.id, 'matches', 'update', b, a, new.edit_reason,
            coalesce(auth.jwt() ->> 'email', current_user));
  end if;
  return null;
end $$;

create trigger matches_audit after update on matches
for each row execute function log_match_change();

create or replace function log_record_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  r := coalesce(new, old);
  insert into audit_logs (tournament_id, match_id, table_name, action, before, after, changed_by)
  values (r.tournament_id, r.match_id, tg_table_name, lower(tg_op),
          case when tg_op <> 'INSERT' then to_jsonb(old) - 'tournament_id' end,
          case when tg_op <> 'DELETE' then to_jsonb(new) - 'tournament_id' end,
          coalesce(auth.jwt() ->> 'email', current_user));
  return null;
end $$;

create trigger goals_audit after insert or update or delete on goals
for each row execute function log_record_change();
create trigger cards_audit after insert or update or delete on cards
for each row execute function log_record_change();

-- 권한: 운영진만 읽기. 쓰기는 위 트리거(security definer)만 한다.
revoke all on audit_logs from anon, authenticated;
grant select on audit_logs to authenticated;
alter table audit_logs enable row level security;
create policy "admin read" on audit_logs for select using (is_admin());
