import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "./csv";
import { fetchTournamentFromSupabase, supabaseConfigured } from "./supabase";
import { assembleTournament } from "./assemble";
import type { Card, Goal, Match, Stage, Team, Tournament } from "./types";

// 데이터 출처만 다르고, 화면·계산은 같은 Tournament 구조를 쓴다.
// Supabase 환경변수가 있으면 DB, 없으면 저장소 CSV(data/<회차>)를 읽는다.
// 주소 뒤 ?t=test 처럼 회차를 고를 수 있다 (점검용 테스트 대회). 없으면 기본 회차.
export async function getTournament(requested?: string): Promise<Tournament> {
  const fallback = process.env.NEXT_PUBLIC_TOURNAMENT_ID ?? "19";
  const id = requested && /^[a-z0-9]{1,20}$/.test(requested) ? requested : fallback;
  return supabaseConfigured() ? fetchTournamentFromSupabase(id) : loadTournamentFromCsv(fallback);
}

const num = (s: string | undefined) => (s === undefined || s === "" ? null : Number(s));

export function loadTournamentFromCsv(id = "19"): Tournament {
  const dir = path.join(process.cwd(), "data", id);
  const read = (f: string) => parseCsv(fs.readFileSync(path.join(dir, f), "utf8"));

  const teams: Team[] = read("teams.csv").map((r) => ({ name: r["팀"], group: r["조"], affiliation: r["소속"] || null }));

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
    forfeit: r["몰수"] === "Y",
    originalHomeScore: null,
    originalAwayScore: null,
    excluded: false,
    excludedReason: null,
    homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0,
    zdp: r["ZDP_이름"] ? { team: r["ZDP_팀"], number: r["ZDP_배번"], name: r["ZDP_이름"] } : null,
    source: r["출처"] || null,
    note: r["비고"] || null,
    updatedBy: null,
    updatedAt: null,
  }));

  const goals: Goal[] = read("goals.csv").map((r) => ({
    matchId: r["경기번호"], team: r["팀"], player: r["선수"], goals: Number(r["골"] || 1),
    shirtNumber: r["배번"] || null, minute: r["시간"] || null, ownGoal: r["자책골"] === "Y",
  }));

  const cards: Card[] = read("cards.csv").map((r) => ({
    matchId: r["경기번호"], team: r["팀"], player: r["선수"] || null, shirtNumber: r["배번"] || null,
    card: r["카드"] === "퇴장" ? "퇴장" : "경고", minute: r["시간"] || null,
  }));

  return assembleTournament({ id, name: `제${id}회 연세배 아마추어 축구대회`, teams, matches, goals, cards, manualOrder: {} });
}
