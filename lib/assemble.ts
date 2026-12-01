import type { Match, Tournament } from "./types";

// 카드 기록을 경기별 팀 경고·퇴장 수로 합친다 (페어플레이 계산용). 두 출처 공통.
export function assembleTournament(t: Omit<Tournament, "matches"> & { matches: Match[] }): Tournament {
  const matches = t.matches.map((m) => ({ ...m, homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0 }));
  for (const c of t.cards) {
    const m = matches.find((x) => x.id === c.matchId);
    if (!m) throw new Error(`카드 기록: 없는 경기번호 ${c.matchId}`);
    const side = c.team === m.home ? "home" : c.team === m.away ? "away" : null;
    if (!side) throw new Error(`카드 기록: ${c.matchId}에 없는 팀 ${c.team}`);
    if (c.card === "퇴장") m[`${side}Red`]++;
    else m[`${side}Yellow`]++;
  }
  return { ...t, matches };
}
