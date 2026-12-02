// data/19/*.csv → Supabase에 넣을 INSERT 문 생성: npm run seed:sql
import fs from "node:fs";

function parseCsv(text) {
  const rows = []; let row = [], cell = "", q = false;
  const s = text.replace(/^﻿/, "");
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n") { row.push(cell); cell = ""; if (row.some(Boolean)) rows.push(row); row = []; }
    else if (c !== "\r") cell += c;
  }
  row.push(cell); if (row.some(Boolean)) rows.push(row);
  const [h, ...b] = rows;
  return b.map((r) => Object.fromEntries(h.map((k, i) => [k, (r[i] ?? "").trim()])));
}
const v = (x, num = false) => (x === "" || x == null ? "null" : num ? Number(x) : `'${String(x).replace(/'/g, "''")}'`);
const read = (f) => parseCsv(fs.readFileSync(`data/19/${f}`, "utf8"));

// 대회 정보(주소 이름·규칙·브랜딩)는 data/19/tournament.json 하나에서 읽는다 (CSV 모드 화면도 같은 파일을 쓴다)
const meta = JSON.parse(fs.readFileSync("data/19/tournament.json", "utf8"));
const j = (o) => `${v(JSON.stringify(o))}::jsonb`;
const out = [
  "-- 제19회 연세배 데이터 (자동 생성: npm run seed:sql). 마이그레이션을 전부 실행한 뒤 실행한다.",
  `insert into tournaments (id, slug, name, series, edition, organizer, venue, start_date, end_date, status, rules, branding) values (${v(meta.id)}, ${v(meta.slug)}, ${v(meta.name)}, ${v(meta.series)}, ${meta.edition}, ${v(meta.organizer)}, ${v(meta.venue)}, ${v(meta.startDate)}, ${v(meta.endDate)}, ${v(meta.status)}, ${j(meta.rules)}, ${j(meta.branding)});`,
];
for (const t of read("teams.csv")) out.push(`insert into teams (tournament_id, name, group_name, affiliation) values ('19', ${v(t["팀"])}, ${v(t["조"])}, ${v(t["소속"])});`);
for (const m of read("matches.csv")) {
  out.push(`insert into matches (tournament_id, id, match_date, match_time, stage, division, group_name, home_team, away_team, home_score, away_score, home_pk, away_pk, forfeit, zdp_team, zdp_number, zdp_name, source_url, note) values ('19', ${v(m["경기번호"])}, ${v(m["날짜"])}, ${v(m["시간"])}, ${v(m["단계"])}, ${v(m["부"])}, ${v(m["조"])}, ${v(m["홈팀"])}, ${v(m["원정팀"])}, ${v(m["홈득점"], true)}, ${v(m["원정득점"], true)}, ${v(m["승부차기_홈"], true)}, ${v(m["승부차기_원정"], true)}, ${m["몰수"] === "Y"}, ${v(m["ZDP_팀"])}, ${v(m["ZDP_배번"])}, ${v(m["ZDP_이름"])}, ${v(m["출처"])}, ${v(m["비고"])});`);
}
for (const g of read("goals.csv")) out.push(`insert into goals (tournament_id, match_id, team, player, goals, shirt_number, minute, own_goal) values ('19', ${v(g["경기번호"])}, ${v(g["팀"])}, ${v(g["선수"])}, ${v(g["골"] || 1, true)}, ${v(g["배번"])}, ${v(g["시간"])}, ${g["자책골"] === "Y"});`);
for (const c of read("cards.csv")) out.push(`insert into cards (tournament_id, match_id, team, player, shirt_number, card, minute) values ('19', ${v(c["경기번호"])}, ${v(c["팀"])}, ${v(c["선수"])}, ${v(c["배번"])}, ${v(c["카드"])}, ${v(c["시간"])});`);
console.log(out.join("\n"));
console.log("-- 초기 데이터 입력은 변경 이력에서 뺀다\ndelete from audit_logs where tournament_id = '19';");
