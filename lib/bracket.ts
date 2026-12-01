import type { Match } from "./types";
import type { StandingRow } from "./standings";

// 19회 규정: 8강은 A–B, C–D, E–F, G–H 고정. 1위부는 각 조 1위, 2위부는 각 조 2위.
export const QF_PAIRS: [string, string][] = [["A", "B"], ["C", "D"], ["E", "F"], ["G", "H"]];

export type Slot = { team: string; locked: false } | { team: null; locked: true; reason: string };

// 조 순위가 확정되지 않으면 해당 자리를 잠근다(팀을 정하지 않는다).
export function groupSlot(
  standings: Record<string, StandingRow[]>,
  matches: Match[],
  group: string,
  rank: number,
): Slot {
  const rows = standings[group];
  if (!rows || rows.length < rank) return { team: null, locked: true, reason: `${group}조 ${rank}위 팀 없음` };
  const pending = matches.filter((m) => m.stage === "조별리그" && m.group === group && !m.excluded && m.homeScore === null);
  if (pending.length > 0) return { team: null, locked: true, reason: `${group}조 경기 ${pending.length}개 결과 미입력` };
  const row = rows[rank - 1];
  // 이 순위 경계(위·아래)에 걸친 완전 동률이 남아 있으면 운영진이 승자승·추첨으로 정해야 한다
  if (row.tiedWith.length > 0) return { team: null, locked: true, reason: `${group}조 ${[row.team, ...row.tiedWith].join("·")} 완전 동률, 운영진 순위 지정 필요` };
  return { team: row.team, locked: false };
}

export function expectedQuarterFinals(standings: Record<string, StandingRow[]>, matches: Match[]) {
  return (["1위부", "2위부"] as const).map((division, d) => ({
    division,
    games: QF_PAIRS.map(([g1, g2], i) => ({
      id: `QF${d + 1}-${i + 1}`,
      slots: [groupSlot(standings, matches, g1, d + 1), groupSlot(standings, matches, g2, d + 1)] as [Slot, Slot],
    })),
  }));
}

// 대진표 화면용: 부별로 8강·4강·결승·3위결정전 묶기
export function bracketByDivision(matches: Match[]) {
  return (["1위부", "2위부"] as const).map((division) => {
    const ms = matches.filter((m) => m.division === division);
    const of = (stage: Match["stage"]) => ms.filter((m) => m.stage === stage).sort((a, b) => a.id.localeCompare(b.id));
    return { division, rounds: [
      { name: "8강", matches: of("8강") },
      { name: "4강", matches: of("4강") },
      { name: "결승", matches: of("결승") },
      { name: "3위결정전", matches: of("3위결정전") },
    ] };
  });
}
