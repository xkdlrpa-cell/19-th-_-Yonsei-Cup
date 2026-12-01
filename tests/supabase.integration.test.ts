// 실제 Supabase(로컬 `supabase start` 또는 테스트용 프로젝트)에 붙어서 권한과 데이터 흐름을 확인한다.
// 실행: SUPABASE_TEST_URL, SUPABASE_TEST_ANON_KEY, SUPABASE_TEST_SERVICE_KEY 를 넣고 npm run test:db
// 주의: 테스트용 계정 2개를 만들고, 경기 1건을 고쳤다가 원래대로 되돌린다. 운영 DB에서 돌리지 말 것.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { fetchTournamentFromSupabase } from "@/lib/supabase";
import { loadTournamentFromCsv } from "@/lib/data";
import { computeGroupStandings } from "@/lib/standings";

const URL = process.env.SUPABASE_TEST_URL!;
const ANON = process.env.SUPABASE_TEST_ANON_KEY!;
const SERVICE = process.env.SUPABASE_TEST_SERVICE_KEY!;
const run = Boolean(URL && ANON && SERVICE);

const ADMIN = { email: "admin-test@example.com", password: "admin-test-pw-123" };
const USER = { email: "user-test@example.com", password: "user-test-pw-123" };
const MATCH = "GS3-8"; // FC연세 Y 8:1 CLT

const client = () => createClient(URL, ANON, { auth: { persistSession: false } });
async function signedIn(acc: typeof ADMIN) {
  const c = client();
  const { error } = await c.auth.signInWithPassword(acc);
  if (error) throw error;
  return c;
}
// updated_by는 공개 열이 아니라서 service(관리 키)로만 직접 읽힌다
const score = async (c: SupabaseClient) =>
  (await c.from("matches").select("home_score,away_score,updated_at").eq("tournament_id", "19").eq("id", MATCH).single()).data!;
const editor = async (c: SupabaseClient) =>
  (await c.from("matches").select("updated_by").eq("tournament_id", "19").eq("id", MATCH).single()).data!.updated_by;

describe.skipIf(!run)("Supabase 권한·데이터 흐름", () => {
  let service: SupabaseClient, anon: SupabaseClient, user: SupabaseClient, admin: SupabaseClient;

  beforeAll(async () => {
    service = createClient(URL, SERVICE, { auth: { persistSession: false } });
    for (const acc of [ADMIN, USER]) {
      const { data } = await service.auth.admin.listUsers();
      const old = data.users.find((u) => u.email === acc.email);
      if (old) await service.auth.admin.deleteUser(old.id);
      const { error } = await service.auth.admin.createUser({ ...acc, email_confirm: true });
      if (error) throw error;
    }
    const { data } = await service.auth.admin.listUsers();
    const adminId = data.users.find((u) => u.email === ADMIN.email)!.id;
    await service.from("admins").insert({ user_id: adminId, email: ADMIN.email });
    anon = client();
    user = await signedIn(USER);
    admin = await signedIn(ADMIN);
  });

  afterAll(async () => {
    if (!run) return;
    await service.from("matches").update({ home_score: 8, away_score: 1 }).eq("tournament_id", "19").eq("id", MATCH);
    await service.from("goals").delete().eq("player", "권한테스트");
  });

  it("DB에서 읽은 데이터로 계산한 조별 순위가 CSV로 계산한 것과 같다 (계산 로직 하나 공유)", async () => {
    const db = await fetchTournamentFromSupabase("19", anon);
    const csv = loadTournamentFromCsv("19");
    expect(db.matches).toHaveLength(39);
    expect(db.goals).toHaveLength(80);
    expect(db.cards).toHaveLength(20);
    const strip = (s: ReturnType<typeof computeGroupStandings>) => JSON.stringify(s);
    expect(strip(computeGroupStandings(db.teams, db.matches, db.manualOrder))).toBe(strip(computeGroupStandings(csv.teams, csv.matches, csv.manualOrder)));
  });

  it("운영진 이메일·수정 사유는 비로그인·일반 계정이 못 읽는다", async () => {
    for (const c of [anon, user]) {
      expect((await c.from("matches").select("updated_by").eq("tournament_id", "19").limit(1)).error).not.toBeNull();
      expect((await c.from("matches").select("edit_reason").eq("tournament_id", "19").limit(1)).error).not.toBeNull();
      expect((await c.rpc("match_editors", { t: "19" })).data ?? []).toHaveLength(0);
    }
    expect(((await admin.rpc("match_editors", { t: "19" })).data ?? []).length).toBe(39);
  });

  it("비로그인: 읽기 가능, 수정·추가 불가", async () => {
    expect((await score(anon)).home_score).toBe(8);
    await anon.from("matches").update({ home_score: 0 }).eq("tournament_id", "19").eq("id", MATCH);
    expect((await score(service)).home_score).toBe(8);
    const { error } = await anon.from("goals").insert({ tournament_id: "19", match_id: MATCH, team: "CLT", player: "권한테스트" });
    expect(error).not.toBeNull();
  });

  it("일반 로그인 계정(운영진 아님): 수정·추가 불가, 스스로 운영진 등록 불가", async () => {
    await user.from("matches").update({ home_score: 0 }).eq("tournament_id", "19").eq("id", MATCH);
    expect((await score(service)).home_score).toBe(8);
    expect((await user.from("goals").insert({ tournament_id: "19", match_id: MATCH, team: "CLT", player: "권한테스트" })).error).not.toBeNull();
    const me = (await user.auth.getUser()).data.user!;
    expect((await user.from("admins").insert({ user_id: me.id, email: USER.email })).error).not.toBeNull();
  });

  it("운영진: 결과 수정 가능, 수정자·시각이 자동으로 남는다", async () => {
    const before = await score(service);
    const { error } = await admin.from("matches").update({ home_score: 1, away_score: 1 }).eq("tournament_id", "19").eq("id", MATCH);
    expect(error).toBeNull();
    const after = await score(anon);
    expect([after.home_score, after.away_score, await editor(service)]).toEqual([1, 1, ADMIN.email]);
    expect(new Date(after.updated_at).getTime()).toBeGreaterThan(new Date(before.updated_at).getTime());

    // 공개 화면이 쓰는 같은 함수로 다시 계산하면 A조 순위가 바뀐 결과를 반영한다
    const t = await fetchTournamentFromSupabase("19", anon);
    const a = computeGroupStandings(t.teams, t.matches).A;
    expect(a.map((r) => [r.team, r.points])).toEqual([["FC연세 Y", 4], ["CLT", 4], ["샤블스", 0]]);
  });

  it("운영진: 득점자를 추가·삭제하면 해당 경기에 수정 기록이 남는다", async () => {
    const before = await score(service);
    const ins = await admin.from("goals").insert({ tournament_id: "19", match_id: MATCH, team: "CLT", player: "권한테스트" }).select().single();
    expect(ins.error).toBeNull();
    const after = await score(anon);
    expect(new Date(after.updated_at).getTime()).toBeGreaterThan(new Date(before.updated_at).getTime());
    expect(await editor(service)).toBe(ADMIN.email);
    expect((await admin.from("goals").delete().eq("id", ins.data!.id)).error).toBeNull();
  });
});
