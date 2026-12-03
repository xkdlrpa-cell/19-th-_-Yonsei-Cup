import type { Card, Goal, Match, Team } from "./types";

// 기록 화면(팀 기록·선수 기록) 계산. 기록지에 실제로 적히는 것만 센다:
// 스코어(전 경기), 득점자·도움·경고·퇴장(기록지가 입력된 경기만), ZDP(경기 결과 게시물).
// 슈팅·점유율 같은 세부 스탯은 아무도 세지 않으므로 만들지 않는다.

// 팀 기록에 넣는 경기: 결과가 있고, 몰수(실제로 안 뛴 3:0)와 순위 제외 경기는 뺀다. 승부차기는 골로 세지 않는다.
export const countedMatches = (matches: Match[]) =>
  matches.filter((m) => m.homeScore !== null && m.awayScore !== null && !m.forfeit && !m.excluded);

export interface TeamRecord {
  team: string;
  group: string;
  played: number;
  gf: number;
  ga: number;
  gd: number;
  cleanSheets: number; // 무실점 경기
  yellow: number;
  red: number;
}

export function computeTeamRecords(teams: Team[], matches: Match[], cards: Card[]): TeamRecord[] {
  const rows = new Map<string, TeamRecord>(
    teams.map((t) => [t.name, { team: t.name, group: t.group, played: 0, gf: 0, ga: 0, gd: 0, cleanSheets: 0, yellow: 0, red: 0 }]),
  );
  for (const m of countedMatches(matches)) {
    for (const [team, f, a] of [[m.home, m.homeScore!, m.awayScore!], [m.away, m.awayScore!, m.homeScore!]] as const) {
      const r = rows.get(team);
      if (!r) continue;
      r.played++; r.gf += f; r.ga += a;
      if (a === 0) r.cleanSheets++;
    }
  }
  for (const c of cards) {
    const r = rows.get(c.team);
    if (!r) continue;
    if (c.card === "퇴장") r.red++; else r.yellow++;
  }
  for (const r of rows.values()) r.gd = r.gf - r.ga;
  return [...rows.values()];
}

export const perGame = (n: number, played: number) => (played ? n / played : 0);

export type TeamSort = "gf" | "ga" | "gd" | "cs" | "cards";
export const TEAM_SORTS: Record<TeamSort, { label: string; key: (r: TeamRecord) => number; asc?: boolean }> = {
  gf: { label: "득점", key: (r) => r.gf },
  ga: { label: "실점", key: (r) => perGame(r.ga, r.played), asc: true }, // 경기 수가 달라서 경기당 실점으로 줄 세운다
  gd: { label: "득실", key: (r) => r.gd },
  cs: { label: "무실점", key: (r) => r.cleanSheets },
  cards: { label: "카드", key: (r) => r.yellow + r.red * 3, asc: true }, // 페어플레이 점수(경고 1·퇴장 3)가 적은 순
};

// 같은 값이면 같은 순위 (1, 2, 2, 4). 동률 안에서는 경기 수가 적은 팀(효율), 그다음 이름 순.
export function sortTeams(rows: TeamRecord[], sort: TeamSort) {
  const s = TEAM_SORTS[sort];
  const dir = s.asc ? 1 : -1;
  const list = rows.filter((r) => r.played > 0).sort((a, b) => dir * (s.key(a) - s.key(b)) || a.played - b.played || a.team.localeCompare(b.team, "ko"));
  return list.map((r, i, arr) => {
    let rank = i + 1;
    for (let j = i - 1; j >= 0 && s.key(arr[j]) === s.key(r); j--) rank = j + 1;
    return { ...r, rank };
  });
}

export interface TeamLeader { label: string; teams: string[]; value: string; sub: string }

// 맨 위 요약 카드. 동률이면 팀을 다 적는다.
export function teamLeaders(rows: TeamRecord[], matches: Match[]): TeamLeader[] {
  const played = rows.filter((r) => r.played > 0);
  const top = (key: (r: TeamRecord) => number, asc = false) => {
    const best = asc ? Math.min(...played.map(key)) : Math.max(...played.map(key));
    return played.filter((r) => key(r) === best);
  };
  if (!played.length) return [];
  const gf = top((r) => r.gf);
  const ga = top((r) => perGame(r.ga, r.played), true);
  const cs = top((r) => r.cleanSheets);
  const counted = countedMatches(matches);
  const total = counted.reduce((n, m) => n + m.homeScore! + m.awayScore!, 0);
  const big = Math.max(...counted.map((m) => m.homeScore! + m.awayScore!));
  const bigM = counted.filter((m) => m.homeScore! + m.awayScore! === big);
  return [
    { label: "최다 득점", teams: gf.map((r) => r.team), value: `${gf[0].gf}골`, sub: `${gf[0].played}경기 · 경기당 ${perGame(gf[0].gf, gf[0].played).toFixed(1)}골` },
    { label: "최소 실점 (경기당)", teams: ga.map((r) => r.team), value: perGame(ga[0].ga, ga[0].played).toFixed(1), sub: `${ga[0].played}경기 ${ga[0].ga}실점` },
    { label: "최다 무실점 경기", teams: cs.map((r) => r.team), value: `${cs[0].cleanSheets}경기`, sub: `${cs[0].played}경기 중` },
    {
      label: "대회 총 득점", teams: [], value: `${total}골`,
      sub: `${counted.length}경기 · 경기당 ${perGame(total, counted.length).toFixed(1)}골 · 최다 ${big}골(${bigM.map((m) => m.id).join(", ")})`,
    },
  ];
}

export interface PlayerRecord {
  player: string;
  team: string;
  number: string | null;
  goals: number;
  assists: number;
  points: number; // 공격포인트 = 득점 + 도움
  yellow: number;
  red: number;
  zdp: number;
}

// 같은 팀·같은 이름을 한 선수로 본다 (배번은 기록지마다 빠지거나 틀리는 일이 있어 묶는 기준으로 쓰지 않는다).
export function computePlayerRecords(goals: Goal[], cards: Card[], matches: Match[]): PlayerRecord[] {
  const map = new Map<string, PlayerRecord>();
  const get = (team: string, player: string, number: string | null) => {
    const k = `${team}|${player}`;
    const r = map.get(k) ?? { player, team, number: null, goals: 0, assists: 0, points: 0, yellow: 0, red: 0, zdp: 0 };
    if (number) r.number = number;
    map.set(k, r);
    return r;
  };
  for (const g of goals) {
    if (!g.ownGoal) get(g.team, g.player, g.shirtNumber).goals += g.goals; // 자책골은 개인 득점이 아니다
    if (g.assist && !g.ownGoal) get(g.team, g.assist, g.assistNumber).assists += 1;
  }
  for (const c of cards) {
    if (!c.player || /^\(.*\)$/.test(c.player.trim())) continue; // 이름 없는 카드('(이름 미기재)' 포함)는 팀 기록에만
    const r = get(c.team, c.player, c.shirtNumber);
    if (c.card === "퇴장") r.red++; else r.yellow++;
  }
  for (const m of matches) if (m.zdp?.name) get(m.zdp.team, m.zdp.name, m.zdp.number || null).zdp++;
  for (const r of map.values()) r.points = r.goals + r.assists;
  return [...map.values()];
}

export type PlayerCat = "goals" | "assists" | "points" | "zdp" | "cards";
export const PLAYER_CATS: Record<PlayerCat, { label: string; unit: string; key: (r: PlayerRecord) => number }> = {
  goals: { label: "득점", unit: "골", key: (r) => r.goals },
  assists: { label: "도움", unit: "도움", key: (r) => r.assists },
  points: { label: "공격포인트", unit: "P", key: (r) => r.points },
  zdp: { label: "ZDP", unit: "회", key: (r) => r.zdp },
  cards: { label: "경고·퇴장", unit: "", key: (r) => r.yellow + r.red * 3 },
};

// 그 항목이 1 이상인 선수만, 많은 순. 같은 값이면 같은 순위.
export function rankPlayers(rows: PlayerRecord[], cat: PlayerCat) {
  const key = PLAYER_CATS[cat].key;
  const tie = (a: PlayerRecord, b: PlayerRecord) =>
    cat === "points" ? b.goals - a.goals : cat === "cards" ? b.red - a.red : 0; // 공격포인트 동률이면 득점 많은 선수 먼저 (순위는 같다)
  const list = rows.filter((r) => key(r) > 0).sort((a, b) => key(b) - key(a) || tie(a, b) || a.player.localeCompare(b.player, "ko"));
  return list.map((r, i, arr) => {
    let rank = i + 1;
    for (let j = i - 1; j >= 0 && key(arr[j]) === key(r); j--) rank = j + 1;
    return { ...r, rank };
  });
}

// 이 대회에 도움 기록이 하나라도 있는지. 없으면 도움·공격포인트 칸을 아예 보여 주지 않는다 (빈 칸 = 0으로 오해).
export const hasAssistData = (goals: Goal[]) => goals.some((g) => g.assist);
