import type { Match, Team } from "./types";
import { YONSEI_RULES, type TournamentRules } from "./tournament-rules";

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
  fairPlay: number; // 대회 설정의 감점(연세배: 경고 -1, 퇴장 -3). 0에 가까울수록 좋음
  tiedWith: string[]; // 자동 기준을 다 써도 같아서 못 가린 팀 (승자승·추첨 등 운영진 지정 필요)
}

const isPlayed = (m: Match) => m.homeScore !== null && m.awayScore !== null;

// 순위 계산에 들어가는 경기 유형: 연세배형은 조별 경기, 풀리그형은 리그 경기 (승강전·토너먼트는 제외)
const countedType = (r: TournamentRules) => (r.format === "league" ? "league" : "group");

// 조별리그(연세배)와 풀리그를 같은 계산으로 다룬다. 풀리그는 리그 전체가 '조' 하나.
// 승점·동률 기준·페어플레이 감점은 대회 설정(rules)을 읽는다. 기본값은 연세배형.
// 승자승·다승·추첨은 대회마다 세부 규정이 달라 자동 계산하지 않는다. 그 앞 기준까지 같으면 tiedWith로 표시하고
// 운영진이 manualOrder로 순서를 고정한다.
export function computeGroupStandings(
  teams: Team[],
  matches: Match[],
  manualOrder: Record<string, string[]> = {},
  rules: TournamentRules = YONSEI_RULES,
): Record<string, StandingRow[]> {
  const type = countedType(rules);
  const counted = matches.filter((m) => m.stageType === type && isPlayed(m) && !m.excluded);
  // 풀리그: 순위에 드는 리그 경기에 나온 팀만 (승강전 상대 같은 다른 리그 팀, 중도 이탈로 경기가 모두 제외된 팀은 뺀다)
  const inLeague = type === "league" ? new Set(matches.filter((m) => m.stageType === "league" && !m.excluded).flatMap((m) => [m.home, m.away])) : null;
  const rows = new Map<string, StandingRow>();
  for (const t of teams.filter((t) => !inLeague || inLeague.has(t.name))) {
    rows.set(t.name, {
      team: t.name, group: t.group, rank: 0, played: 0, won: 0, drawn: 0, lost: 0,
      gf: 0, ga: 0, gd: 0, points: 0, fairPlay: 0, tiedWith: [],
    });
  }

  const { win, draw, loss } = rules.points;
  const fp = rules.fairPlay ?? { yellow: 0, red: 0 };
  for (const m of counted) {
    const h = rows.get(m.home);
    const a = rows.get(m.away);
    if (!h || !a) throw new Error(`${m.id}: 등록되지 않은 팀 (${m.home} / ${m.away})`);
    // 몰수 경기도 공식 스코어(3:0)가 들어 있으므로 그대로 쓴다. 실제 스코어는 originalHome/AwayScore에 따로 보존.
    const hs = m.homeScore!;
    const as = m.awayScore!;
    h.played++; a.played++;
    h.gf += hs; h.ga += as; a.gf += as; a.ga += hs;
    if (hs > as) { h.won++; a.lost++; h.points += win; a.points += loss; }
    else if (hs < as) { a.won++; h.lost++; a.points += win; h.points += loss; }
    else { h.drawn++; a.drawn++; h.points += draw; a.points += draw; }
    h.fairPlay += fp.yellow * m.homeYellow + fp.red * m.homeRed;
    a.fairPlay += fp.yellow * m.awayYellow + fp.red * m.awayRed;
  }

  const byGroup: Record<string, StandingRow[]> = {};
  for (const r of rows.values()) {
    r.gd = r.gf - r.ga;
    (byGroup[r.group] ??= []).push(r);
  }

  // 대회 설정의 동률 기준을 앞에서부터. 승자승·추첨(manual)을 만나면 거기서 멈추고 운영진 고정에 맡긴다.
  const KEY: Partial<Record<string, (r: StandingRow) => number>> = {
    points: (r) => r.points, goal_diff: (r) => r.gd, goals_for: (r) => r.gf,
    fair_play: (r) => r.fairPlay, most_wins: (r) => r.won,
  };
  const auto: ((r: StandingRow) => number)[] = [];
  for (const tb of rules.tiebreakers) {
    if (tb === "head_to_head" || tb === "manual") break;
    if (tb === "fair_play" && !rules.fairPlay) continue;
    const f = KEY[tb];
    if (f) auto.push(f);
  }
  const key = (r: StandingRow) => auto.map((f) => f(r));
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
