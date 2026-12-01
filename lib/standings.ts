import type { Match, Team } from "./types";

export interface StandingRow {
  team: string;
  group: string;
  rank: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  gd: number;
  points: number;
  fairPlay: number; // 경고 -1, 퇴장 -3 (0에 가까울수록 좋음)
  tiedWith: string[]; // 페어플레이까지 같아서 자동으로 못 가린 팀 (승자승·추첨 필요)
}

const isPlayed = (m: Match) => m.homeScore !== null && m.awayScore !== null;

export function computeGroupStandings(
  teams: Team[],
  matches: Match[],
  manualOrder: Record<string, string[]> = {},
): Record<string, StandingRow[]> {
  const rows = new Map<string, StandingRow>();
  for (const t of teams) {
    rows.set(t.name, {
      team: t.name, group: t.group, rank: 0, played: 0, won: 0, drawn: 0, lost: 0,
      gf: 0, ga: 0, gd: 0, points: 0, fairPlay: 0, tiedWith: [],
    });
  }

  for (const m of matches) {
    if (m.stage !== "조별리그" || !isPlayed(m)) continue;
    const h = rows.get(m.home);
    const a = rows.get(m.away);
    if (!h || !a) throw new Error(`${m.id}: 등록되지 않은 팀 (${m.home} / ${m.away})`);
    const hs = m.forfeit ? (m.homeScore! > m.awayScore! ? 3 : 0) : m.homeScore!;
    const as = m.forfeit ? (m.awayScore! > m.homeScore! ? 3 : 0) : m.awayScore!;
    h.played++; a.played++;
    h.gf += hs; h.ga += as; a.gf += as; a.ga += hs;
    if (hs > as) { h.won++; a.lost++; h.points += 3; }
    else if (hs < as) { a.won++; h.lost++; a.points += 3; }
    else { h.drawn++; a.drawn++; h.points++; a.points++; }
    h.fairPlay -= m.homeYellow + 3 * m.homeRed;
    a.fairPlay -= m.awayYellow + 3 * m.awayRed;
  }

  const byGroup: Record<string, StandingRow[]> = {};
  for (const r of rows.values()) {
    r.gd = r.gf - r.ga;
    (byGroup[r.group] ??= []).push(r);
  }

  // 승점 → 골득실 → 다득점 → 페어플레이. 그 다음(승자승·추첨)은 운영진 수동 고정.
  const key = (r: StandingRow) => [r.points, r.gd, r.gf, r.fairPlay];
  const cmp = (x: StandingRow, y: StandingRow) => {
    const kx = key(x), ky = key(y);
    for (let i = 0; i < kx.length; i++) if (kx[i] !== ky[i]) return ky[i] - kx[i];
    return 0;
  };

  for (const [g, list] of Object.entries(byGroup)) {
    const manual = manualOrder[g] ?? [];
    list.sort((x, y) => {
      const c = cmp(x, y);
      if (c !== 0) return c;
      const ix = manual.indexOf(x.team), iy = manual.indexOf(y.team);
      if (ix !== -1 && iy !== -1) return ix - iy;
      return x.team.localeCompare(y.team, "ko");
    });
    list.forEach((r, i) => {
      r.rank = i + 1;
      const manualCovers = (t: string) => manual.includes(r.team) && manual.includes(t);
      r.tiedWith = list.filter((o) => o !== r && cmp(o, r) === 0 && !manualCovers(o.team)).map((o) => o.team);
    });
  }
  return Object.fromEntries(Object.entries(byGroup).sort(([a], [b]) => a.localeCompare(b)));
}

// 승부차기까지 반영한 승자. 결과가 없으면 null.
export function winnerOf(m: Match): string | null {
  if (!isPlayed(m)) return null;
  if (m.homeScore! !== m.awayScore!) return m.homeScore! > m.awayScore! ? m.home : m.away;
  if (m.homePk !== null && m.awayPk !== null && m.homePk !== m.awayPk) return m.homePk > m.awayPk ? m.home : m.away;
  return null;
}
