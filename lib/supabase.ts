import { correctionFromRow } from "./corrections";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Card, Goal, Match, Tournament } from "./types";
import { assembleTournament } from "./assemble";
import { syncSessionCookie } from "./session-cookie";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export const supabaseConfigured = () => Boolean(URL && KEY);

let browserClient: SupabaseClient | null = null;
// 운영진·열람자 화면(브라우저)용. 로그인 상태를 브라우저에 유지하고, 서버 화면용 쿠키에도 맞춰 둔다 (lib/session-cookie.ts)
export function getBrowserClient() {
  if (!URL || !KEY) throw new Error("Supabase 환경변수(NEXT_PUBLIC_SUPABASE_URL / ANON_KEY)가 없습니다.");
  if (!browserClient) {
    browserClient = createClient(URL, KEY);
    browserClient.auth.onAuthStateChange((_event, session) => syncSessionCookie(session));
  }
  return browserClient;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export function matchFromRow(r: any): Match {
  return {
    id: r.id,
    date: r.match_date,
    time: r.match_time ? String(r.match_time).slice(0, 5) : null,
    stage: r.stage,
    stageType: r.stage_type ?? (r.stage === "조별리그" ? "group" : "knockout"),
    round: r.round ?? null,
    venue: r.venue ?? null,
    division: r.division,
    group: r.group_name,
    home: r.home_team,
    away: r.away_team,
    homeScore: r.home_score,
    awayScore: r.away_score,
    homePk: r.home_pk,
    awayPk: r.away_pk,
    forfeit: r.forfeit,
    originalHomeScore: r.original_home_score,
    originalAwayScore: r.original_away_score,
    excluded: r.excluded,
    excludedReason: r.excluded_reason,
    homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0,
    zdp: r.zdp_name ? { team: r.zdp_team ?? "", number: r.zdp_number ?? "", name: r.zdp_name } : null,
    source: r.source_url,
    note: r.note,
    updatedBy: r.updated_by ?? null,
    updatedAt: r.updated_at,
  };
}

export const goalFromRow = (r: any): Goal => ({
  id: r.id, matchId: r.match_id, team: r.team, player: r.player, goals: r.goals,
  shirtNumber: r.shirt_number, minute: r.minute, ownGoal: r.own_goal,
  assist: r.assist ?? null, assistNumber: r.assist_number ?? null,
});

export const cardFromRow = (r: any): Card => ({
  id: r.id, matchId: r.match_id, team: r.team, player: r.player, shirtNumber: r.shirt_number,
  card: r.card, minute: r.minute,
});

// 공개로 읽을 수 있는 경기 열 (updated_by·edit_reason은 운영진 전용, 마이그레이션 20261201020000 참고)
export const MATCH_COLUMNS =
  "tournament_id,id,match_date,match_time,stage,stage_type,round,venue,division,group_name,home_team,away_team,home_score,away_score," +
  "home_pk,away_pk,forfeit,original_home_score,original_away_score,excluded,excluded_reason,zdp_team,zdp_number,zdp_name,source_url,note,updated_at";

export async function fetchTournamentFromSupabase(id: string, client?: SupabaseClient): Promise<Tournament> {
  const sb = client ?? createClient(URL!, KEY!, { auth: { persistSession: false } });
  const q = (table: string) => sb.from(table).select((table === "matches" ? MATCH_COLUMNS : "*") as "*").eq("tournament_id", id);
  const [tr, teams, matches, goals, cards, corr] = await Promise.all([
    sb.from("tournaments").select("*").eq("id", id).single(),
    q("teams"), q("matches"), q("goals"), q("cards"),
    sb.rpc("public_corrections", { t: id }),
  ]);
  for (const r of [tr, teams, matches, goals, cards]) if (r.error) throw new Error(`Supabase 조회 실패: ${r.error.message}`);

  const manualOrder: Record<string, string[]> = {};
  for (const t of [...teams.data!].filter((t) => t.manual_rank != null).sort((a, b) => a.manual_rank - b.manual_rank)) {
    (manualOrder[t.group_name] ??= []).push(t.name);
  }

  return assembleTournament({
    id,
    name: tr.data!.name,
    teams: teams.data!.map((t) => ({ name: t.name, group: t.group_name, affiliation: t.affiliation })),
    matches: matches.data!.map(matchFromRow),
    goals: goals.data!.map(goalFromRow),
    cards: cards.data!.map(cardFromRow),
    manualOrder,
    // 정정 목록은 부가 정보: 함수가 아직 없거나 실패해도 기록 화면은 그대로 보여 준다
    corrections: corr.error ? [] : (corr.data ?? []).map(correctionFromRow),
  });
}
