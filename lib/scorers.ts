import type { Goal } from "./types";

export interface ScorerRow { rank: number; player: string; team: string; goals: number }

export function computeScorers(goals: Goal[]): ScorerRow[] {
  const map = new Map<string, ScorerRow>();
  for (const g of goals) {
    const k = `${g.team}|${g.player}`;
    const row = map.get(k) ?? { rank: 0, player: g.player, team: g.team, goals: 0 };
    row.goals += g.goals;
    map.set(k, row);
  }
  const list = [...map.values()].sort((a, b) => b.goals - a.goals || a.player.localeCompare(b.player, "ko"));
  list.forEach((r, i) => { r.rank = i > 0 && list[i - 1].goals === r.goals ? list[i - 1].rank : i + 1; });
  return list;
}
