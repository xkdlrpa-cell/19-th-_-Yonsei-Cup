import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv";
import type { Match, Stage, Tournament } from "./types";

// 1단계: 저장소의 CSV(data/19)를 읽는다. 2단계에서 Supabase 조회로 바꾼다 (화면 코드는 그대로).
const num = (s: string) => (s === "" ? null : Number(s));

export function loadTournament(id = "19"): Tournament {
  const dir = path.join(process.cwd(), "data", id);
  const read = (f: string) => parseCsv(fs.readFileSync(path.join(dir, f), "utf8"));

  const teams = read("teams.csv").map((r) => ({ name: r["팀"], group: r["조"], affiliation: r["소속"] || null }));

  const matches: Match[] = read("matches.csv").map((r) => ({
    id: r["경기번호"],
    date: r["날짜"],
    time: r["시간"] || null,
    stage: r["단계"] as Stage,
    division: (r["부"] || null) as Match["division"],
    group: r["조"] || null,
    home: r["홈팀"],
    away: r["원정팀"],
    homeScore: num(r["홈득점"]),
    awayScore: num(r["원정득점"]),
    homePk: num(r["승부차기_홈"]),
    awayPk: num(r["승부차기_원정"]),
    forfeit: r["몰수"] === "Y", // 몰수 경기는 3:0 처리
    homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0,
    zdp: r["ZDP_이름"] ? { team: r["ZDP_팀"], number: r["ZDP_배번"], name: r["ZDP_이름"] } : null,
    source: r["출처"] || null,
    note: r["비고"] || null,
  }));

  const goals = read("goals.csv").map((r) => ({
    matchId: r["경기번호"], team: r["팀"], player: r["선수"], goals: Number(r["골"] || 1),
  }));

  return { id, name: `제${id}회 연세배 아마추어 축구대회`, teams, matches, goals, manualOrder: {} };
}
