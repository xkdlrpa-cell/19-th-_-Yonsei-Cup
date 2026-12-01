import type { Goal, Match } from "./types";

export interface ScorerRow { rank: number; player: string; team: string; goals: number }

export function computeScorers(goals: Goal[]): ScorerRow[] {
  const map = new Map<string, ScorerRow>();
  for (const g of goals) {
    if (g.ownGoal) continue; // 자책골은 득점 순위에서 제외
    const k = `${g.team}|${g.player}`;
    const row = map.get(k) ?? { rank: 0, player: g.player, team: g.team, goals: 0 };
    row.goals += g.goals;
    map.set(k, row);
  }
  const list = [...map.values()].sort((a, b) => b.goals - a.goals || a.player.localeCompare(b.player, "ko"));
  list.forEach((r, i) => { r.rank = i > 0 && list[i - 1].goals === r.goals ? list[i - 1].rank : i + 1; });
  return list;
}

// 득점자 기록이 스코어와 맞게 다 들어간 경기 수. 몰수 경기(실제 득점 없음)와 미진행 경기는 분모에서 뺀다.
export function goalCoverage(matches: Match[], goals: Goal[]) {
  const target = matches.filter((m) => m.homeScore !== null && !m.forfeit);
  const complete = target.filter((m) => {
    const sum = (team: string) => goals.filter((g) => g.matchId === m.id && g.team === team).reduce((n, g) => n + g.goals, 0);
    return sum(m.home) === m.homeScore && sum(m.away) === m.awayScore;
  });
  const missing = target.filter((m) => !complete.includes(m)).map((m) => m.id);
  return { complete: complete.length, total: target.length, missing };
}
