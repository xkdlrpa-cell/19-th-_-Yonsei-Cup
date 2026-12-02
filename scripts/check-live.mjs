// 실환경 점검: 실제 Supabase + 배포된 사이트에서 '테스트 대회(test)'의 TEST-1 경기로
// 입력 → 정정 → 복구, 권한 차단, 변경 이력, 공개 화면 반영(캐시)을 확인한다. 실제 19회 데이터는 건드리지 않는다.
//
// 준비: supabase/test_tournament.sql 실행, 점검용 계정 2개(운영진/일반)
//   node scripts/check-live.mjs signup   → 점검용 계정 가입 요청 (이메일 확인·운영진 등록은 SQL로)
//   node scripts/check-live.mjs          → 점검 실행
// 환경변수: SUPABASE_URL, SUPABASE_ANON_KEY, SITE_URL(예: https://xxx.vercel.app, 없으면 화면 점검 생략),
//          CHECK_ADMIN_EMAIL, CHECK_ADMIN_PASSWORD, CHECK_USER_EMAIL, CHECK_USER_PASSWORD
import { createClient } from "@supabase/supabase-js";

const env = (k) => process.env[k] ?? "";
const URL = env("SUPABASE_URL"), KEY = env("SUPABASE_ANON_KEY"), SITE = env("SITE_URL").replace(/\/$/, "");
const ADMIN = { email: env("CHECK_ADMIN_EMAIL"), password: env("CHECK_ADMIN_PASSWORD") };
const USER = { email: env("CHECK_USER_EMAIL"), password: env("CHECK_USER_PASSWORD") };
if (!URL || !KEY || !ADMIN.email || !USER.email) { console.error("환경변수를 채워 주세요 (파일 상단 설명)."); process.exit(2); }

const T = "test", M = "TEST-1";
const client = () => createClient(URL, KEY, { auth: { persistSession: false } });

if (process.argv[2] === "signup") {
  for (const acc of [ADMIN, USER]) {
    const { error } = await client().auth.signUp(acc);
    console.log(acc.email, error ? `실패: ${error.message}` : "가입 요청 완료");
  }
  console.log("\n다음 SQL을 실행하세요:\n" +
    `update auth.users set email_confirmed_at = now() where email in ('${ADMIN.email}', '${USER.email}') and email_confirmed_at is null;\n` +
    `insert into admins (user_id, email) select id, email from auth.users where email = '${ADMIN.email}' on conflict do nothing;`);
  process.exit(0);
}

const results = [];
const check = (name, ok, detail = "") => { results.push({ name, ok, detail }); console.log(`${ok ? "✅" : "❌"} ${name}${detail ? ` (${detail})` : ""}`); };
const signIn = async (acc) => { const c = client(); const { error } = await c.auth.signInWithPassword(acc); if (error) throw new Error(`${acc.email} 로그인 실패: ${error.message}`); return c; };
const row = async (c) => (await c.from("matches").select("home_score,away_score").eq("tournament_id", T).eq("id", M).single()).data;
const editorOf = async (c) => ((await c.rpc("match_editors", { t: T })).data ?? []).find((e) => e.id === M)?.updated_by;
const logCount = async (c) => (await c.from("audit_logs").select("id", { count: "exact", head: true }).eq("tournament_id", T).eq("match_id", M)).count ?? 0;

async function sitePoints() {
  // 배포된 공개 순위표를 직접 받아 '테스트 A/B'의 승점을 읽는다 (캐시가 남아 있으면 이전 값이 보인다)
  const html = await (await fetch(`${SITE}/${T}/standings?_=${Date.now()}`, { cache: "no-store" })).text();
  const pts = {};
  for (const m of html.matchAll(/data-team="([^"]+)"[^>]*data-points="(\d+)"/g)) pts[m[1]] = Number(m[2]);
  return pts;
}
async function expectSite(label, a, b) {
  if (!SITE) return;
  const p = await sitePoints();
  check(`공개 화면 반영: ${label}`, p["테스트 A"] === a && p["테스트 B"] === b, `화면 A ${p["테스트 A"]}점 / B ${p["테스트 B"]}점, 기대 A ${a} / B ${b}`);
}

const anon = client();
const user = await signIn(USER);
const admin = await signIn(ADMIN);
const original = await row(admin);
check("비로그인 읽기", original !== null && (await row(anon)) !== null);
if (SITE) {
  const res = await fetch(`${SITE}/`);
  check("배포 사이트 응답", res.ok, `HTTP ${res.status}`);
  // 페이지와 브라우저로 내려가는 JS 파일 전부에서 비밀 키 흔적을 찾는다
  const html = await (await fetch(`${SITE}/admin`)).text();
  const chunks = [...new Set([...html.matchAll(/src="(\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]))];
  const bodies = [html, ...(await Promise.all(chunks.map(async (c) => (await fetch(SITE + c)).text())))];
  // 실제 키 모양만 찾는다: sb_secret_로 시작하는 키, 또는 role이 service_role인 JWT (라이브러리 코드 속 단어는 무시)
  const isServiceJwt = (t) => { try { return JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString()).role === "service_role"; } catch { return false; } };
  const leaked = bodies.some((b) => /sb_secret_[A-Za-z0-9_-]{16,}/.test(b) || [...b.matchAll(/eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/g)].some((m) => isServiceJwt(m[0])));
  check("브라우저로 가는 코드에 비밀 키 없음", !leaked, `JS 파일 ${chunks.length}개 검사`);
  // 여러 대회 주소: 대회 목록, 대회별 주소, 옛 주소 이동, 없는 대회 404
  const home = await (await fetch(`${SITE}/`)).text();
  check("대회 목록에 19회가 있고 점검용 대회는 없음", home.includes("/yonsei-19") && !home.includes('href="/test"'));
  check("대회 주소 /yonsei-19 열림", (await fetch(`${SITE}/yonsei-19`)).ok);
  const moved = await fetch(`${SITE}/standings`, { redirect: "manual" });
  check("옛 주소 /standings → /yonsei-19/standings", [301, 308].includes(moved.status) && (moved.headers.get("location") ?? "").endsWith("/yonsei-19/standings"), `HTTP ${moved.status}`);
  check("없는 대회 주소는 404", (await fetch(`${SITE}/no-such-cup`)).status === 404);
}

// 쓰기 차단
for (const [who, c] of [["비로그인", anon], ["일반 계정", user]]) {
  await c.from("matches").update({ home_score: 9, away_score: 9 }).eq("tournament_id", T).eq("id", M);
  const now = await row(admin);
  check(`${who} 결과 수정 차단`, now.home_score === original.home_score && now.away_score === original.away_score);
  const g = await c.from("goals").insert({ tournament_id: T, match_id: M, team: "테스트 A", player: "점검" });
  check(`${who} 득점 추가 차단`, g.error !== null);
  const logs = (await c.from("audit_logs").select("id").eq("tournament_id", T)).data ?? [];
  check(`${who} 변경 이력 열람 차단`, logs.length === 0);
  const col = await c.from("matches").select("updated_by,edit_reason").eq("tournament_id", T).limit(1);
  check(`${who} 운영진 이메일·수정 사유 열람 차단`, col.error !== null && !(await editorOf(c)));
}
const me = (await user.auth.getUser()).data.user;
check("일반 계정 스스로 운영진 등록 차단", (await user.from("admins").insert({ user_id: me.id, email: USER.email })).error !== null);
check("일반 계정 스스로 대회 운영진 등록 차단", (await user.from("tournament_admins").insert({ tournament_id: T, user_id: me.id, role: "owner" })).error !== null);

// 운영진: 입력 → 정정 → 복구
const before = await logCount(admin);
const save = async (h, a, reason) => {
  const { error } = await admin.from("matches").update({ home_score: h, away_score: a, edit_reason: reason }).eq("tournament_id", T).eq("id", M);
  return error;
};
let err = await save(2, 1, "점검: 입력");
let r = await row(admin);
check("운영진 결과 입력 (2:1)", !err && r.home_score === 2 && r.away_score === 1 && (await editorOf(admin)) === ADMIN.email, err?.message ?? `수정자 ${await editorOf(admin)}`);
await expectSite("입력 후 A 3점", 3, 0);

err = await save(1, 2, "점검: 정정");
r = await row(admin);
check("운영진 결과 정정 (1:2)", !err && r.home_score === 1 && r.away_score === 2, err?.message ?? "");
await expectSite("정정 후 B 3점", 0, 3);

const logs = (await admin.from("audit_logs").select("*").eq("tournament_id", T).eq("match_id", M).order("id", { ascending: false }).limit(1)).data ?? [];
const last = logs[0];
check("변경 이력에 전후 값·사유·수정자 기록", last && last.before?.home_score === 2 && last.after?.home_score === 1 && last.reason === "점검: 정정" && last.changed_by === ADMIN.email,
  last ? `${JSON.stringify(last.before)} → ${JSON.stringify(last.after)}` : "이력 없음");

const tamper = await admin.from("audit_logs").delete().eq("id", last?.id ?? -1).select();
const stillThere = (await admin.from("audit_logs").select("id").eq("id", last?.id ?? -1)).data ?? [];
check("운영진도 변경 이력 삭제 불가", (tamper.data ?? []).length === 0 && stillThere.length === 1);
await admin.from("audit_logs").update({ reason: "조작" }).eq("id", last?.id ?? -1);
const after = (await admin.from("audit_logs").select("reason").eq("id", last?.id ?? -1).single()).data;
check("운영진도 변경 이력 수정 불가", after?.reason === "점검: 정정");
const forged = await admin.from("audit_logs").insert({ tournament_id: T, match_id: M, table_name: "matches", action: "update", changed_by: "가짜" });
check("변경 이력 직접 추가(위조) 불가", forged.error !== null);

err = await save(original.home_score, original.away_score, "점검: 원상복구");
r = await row(admin);
check("원상복구", !err && r.home_score === original.home_score && r.away_score === original.away_score);
await expectSite("복구 후 둘 다 0점", 0, 0);
check("이력 3건 추가 (입력·정정·복구)", (await logCount(admin)) - before === 3);

const failed = results.filter((x) => !x.ok);
console.log(`\n${results.length - failed.length}/${results.length} 통과`);
process.exit(failed.length ? 1 : 0);
