import type { Match } from "./types";
import { winnerOf } from "./standings";

const key = (m: Match) => m.date + (m.time ?? "99:99");

// 부별 우승·준우승·3위 (결승·3위결정전 결과에서)
export function podium(matches: Match[]) {
  return (["1위부", "2위부"] as const).map((division) => {
    const final = matches.find((m) => m.division === division && m.stage === "결승");
    const third = matches.find((m) => m.division === division && m.stage === "3위결정전");
    const champion = final ? winnerOf(final) : null;
    return {
      division,
      champion,
      runnerUp: final && champion ? (champion === final.home ? final.away : final.home) : null,
      third: third ? winnerOf(third) : null,
      final: final ?? null,
    };
  });
}

export const recentMatches = (matches: Match[], n = 3) =>
  matches.filter((m) => m.homeScore !== null).sort((a, b) => key(b).localeCompare(key(a))).slice(0, n);

export const upcomingMatches = (matches: Match[], n = 3) =>
  matches.filter((m) => m.homeScore === null && !m.forfeit).sort((a, b) => key(a).localeCompare(key(b))).slice(0, n);

// 조별리그 최근 경기 결과 (오래된 → 최근). 승 W / 무 D / 패 L
export function formOf(team: string, matches: Match[]) {
  return matches
    .filter((m) => (m.stageType === "group" || m.stageType === "league") && !m.excluded && m.homeScore !== null && (m.home === team || m.away === team))
    .sort((a, b) => key(a).localeCompare(key(b)))
    .map((m) => {
      const mine = m.home === team ? m.homeScore! : m.awayScore!;
      const theirs = m.home === team ? m.awayScore! : m.homeScore!;
      const opp = m.home === team ? m.away : m.home;
      return {
        id: m.id, result: mine > theirs ? "W" : mine < theirs ? "L" : "D", label: `${opp} ${mine}:${theirs}`,
        opp, score: `${mine}:${theirs}`, date: m.date, home: m.home === team, forfeit: m.forfeit, pk: m.homePk !== null ? (m.home === team ? `${m.homePk}:${m.awayPk}` : `${m.awayPk}:${m.homePk}`) : null,
      } as const;
    });
}
