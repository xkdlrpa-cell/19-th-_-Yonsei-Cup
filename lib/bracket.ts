import type { Match } from "./types";
import type { StandingRow } from "./standings";

// 19회 규정: 8강은 A–B, C–D, E–F, G–H 고정. 1위부는 각 조 1위, 2위부는 각 조 2위.
export const QF_PAIRS: [string, string][] = [["A", "B"], ["C", "D"], ["E", "F"], ["G", "H"]];

export function expectedQuarterFinals(standings: Record<string, StandingRow[]>) {
  const pick = (g: string, rank: number) => standings[g]?.[rank - 1]?.team ?? null;
  return (["1위부", "2위부"] as const).map((division, d) => ({
    division,
    games: QF_PAIRS.map(([g1, g2], i) => ({
      id: `QF${d + 1}-${i + 1}`,
      teams: [pick(g1, d + 1), pick(g2, d + 1)] as [string | null, string | null],
    })),
  }));
}

// 대진표 화면용: 부별로 8강·4강·3위결정전·결승 묶기
export function bracketByDivision(matches: Match[]) {
  const order = (m: Match) => m.id;
  return (["1위부", "2위부"] as const).map((division) => {
    const ms = matches.filter((m) => m.division === division);
    const of = (stage: Match["stage"]) => ms.filter((m) => m.stage === stage).sort((a, b) => order(a).localeCompare(order(b)));
    return { division, rounds: [
      { name: "8강", matches: of("8강") },
      { name: "4강", matches: of("4강") },
      { name: "결승", matches: of("결승") },
      { name: "3위결정전", matches: of("3위결정전") },
    ] };
  });
}
