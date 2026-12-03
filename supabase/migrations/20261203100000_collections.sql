-- 대회 묶음(collection): 한 단체가 여는 여러 대회를 한 주소에 모은다.
-- 예: 서울권 대학 축구 2026 = S·A·B·L 리그 4개. 묶음 주소(/<slug>)에서 리그를 고르고, 각 리그는 자기 주소·색으로 열린다.
-- 기존 대회(19회, test)는 묶음 없이 그대로 둔다. 여러 번 실행해도 결과가 같다.

create table if not exists collections (
  id text primary key,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,39}$'),
  name text not null,
  description text,
  is_public boolean not null default false,
  branding jsonb not null default '{}'::jsonb,   -- 묶음 화면 색·영문 제목 (대회 branding과 같은 모양)
  created_at timestamptz not null default now()
);

alter table tournaments
  add column if not exists collection_id text references collections(id) on delete set null,
  add column if not exists collection_order int;

-- 같은 주소 이름을 대회와 묶음이 함께 쓰면 안 된다 (둘 다 /<slug>로 열린다)
create or replace function slug_not_taken_by_collection() returns trigger language plpgsql as $$
begin
  if exists (select 1 from collections where slug = new.slug) then
    raise exception '주소 이름 %은(는) 대회 묶음이 이미 쓰고 있습니다', new.slug;
  end if;
  return new;
end $$;
drop trigger if exists tournaments_slug_vs_collection on tournaments;
create trigger tournaments_slug_vs_collection before insert or update of slug on tournaments
  for each row execute function slug_not_taken_by_collection();

create or replace function slug_not_taken_by_tournament() returns trigger language plpgsql as $$
begin
  if exists (select 1 from tournaments where slug = new.slug) then
    raise exception '주소 이름 %은(는) 대회가 이미 쓰고 있습니다', new.slug;
  end if;
  return new;
end $$;
drop trigger if exists collections_slug_vs_tournament on collections;
create trigger collections_slug_vs_tournament before insert or update of slug on collections
  for each row execute function slug_not_taken_by_tournament();

-- 묶음은 공개거나, 묶음 안의 대회 하나라도 볼 수 있는 사람(운영진·열람자)에게만 보인다
create or replace function collection_visible(c text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from collections where id = c and is_public)
      or exists (select 1 from tournaments t where t.collection_id = c and tournament_visible(t.id));
$$;
revoke all on function collection_visible(text) from public;
grant execute on function collection_visible(text) to anon, authenticated;

alter table collections enable row level security;
revoke all on collections from anon, authenticated;
grant select on collections to anon, authenticated;
drop policy if exists "read" on collections;
create policy "read" on collections for select using (collection_visible(id));
-- 묶음 만들기·고치기는 지금은 SQL Editor(서비스 키)로만 한다. 화면은 나중 단계.
