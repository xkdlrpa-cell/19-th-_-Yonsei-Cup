// 모바일 결과 입력(2단계)의 계산 부분. 화면(app/[slug]/admin/input)과 분리해 테스트한다.
// 흐름: 기존 기록 → 입력 상태(InputState) → 임시 저장(match_drafts.data) → 검사 → 확정 요청(confirm_match_draft의 p)
import type { Card, Goal, Match } from "./types";
import { INPUT_STEPS, type InputStep, type TournamentRules } from "./tournament-rules";

export interface InputGoal {
  id: number | null; // 이미 저장된 행이면 DB 행 번호 (정정 때 바뀐 행만 고치려고 유지)
  team: string; // 골이 인정된 팀 (자책골이면 득을 본 팀)
  number: string;
  name: string;
  minute: string;
  ownGoal: boolean;
  assistNumber: string;
  assistName: string;
}
export interface InputCard {
  id: number | null;
  team: string;
  number: string;
  name: string;
  card: "경고" | "퇴장";
  minute: string;
}
export interface InputState {
  homeScore: number | null;
  awayScore: number | null;
  homePk: number | null;
  awayPk: number | null;
  forfeit: boolean;
  originalHomeScore: number | null;
  originalAwayScore: number | null;
  goals: InputGoal[];
  cards: InputCard[];
  mom: { team: string; number: string; name: string };
  note: string;
}
export interface RosterEntry { team: string; number: string; name: string; registered: boolean }

export const emptyGoal = (team: string): InputGoal => ({ id: null, team, number: "", name: "", minute: "", ownGoal: false, assistNumber: "", assistName: "" });
export const emptyCard = (team: string): InputCard => ({ id: null, team, number: "", name: "", card: "경고", minute: "" });

// 기존 기록에서 입력 상태 만들기. 득점 한 행에 여러 골(goals>1)이 있으면 한 골씩 풀지 않고 그대로 둔다(행 번호 유지).
export function stateFromRecords(m: Match, goals: Goal[], cards: Card[]): InputState {
  return {
    homeScore: m.homeScore, awayScore: m.awayScore, homePk: m.homePk, awayPk: m.awayPk,
    forfeit: m.forfeit, originalHomeScore: m.originalHomeScore, originalAwayScore: m.originalAwayScore,
    goals: goals.filter((g) => g.matchId === m.id).flatMap((g) => {
      const base: InputGoal = {
        id: g.id ?? null, team: g.team, number: g.shirtNumber ?? "", name: g.player, minute: g.minute ?? "",
        ownGoal: g.ownGoal, assistNumber: g.assistNumber ?? "", assistName: g.assist ?? "",
      };
      // 여러 골이 한 행이면 첫 골만 행 번호를 갖고 나머지는 새 행으로 (확정하면 한 골 한 행이 된다)
      return Array.from({ length: Math.max(1, g.goals) }, (_, i) => (i === 0 ? base : { ...base, id: null }));
    }).sort((a, b) => minuteKey(a.minute) - minuteKey(b.minute)), // 기존 기록은 분 순서로 보여 준다 (분 없는 줄은 뒤로)
    cards: cards.filter((c) => c.matchId === m.id).map((c) => ({
      id: c.id ?? null, team: c.team, number: c.shirtNumber ?? "", name: c.player ?? "", card: c.card, minute: c.minute ?? "",
    })),
    mom: { team: m.zdp?.team ?? "", number: m.zdp?.number ?? "", name: m.zdp?.name ?? "" },
    note: m.note ?? "",
  };
}

// 단계 순서. 대회 설정(rules.input.steps)이 있으면 그 순서, 빠진 단계는 뒤에 붙인다. 검토는 항상 마지막.
export function stepsFor(rules: TournamentRules): (InputStep | "review")[] {
  const set = rules.input?.steps?.length ? rules.input.steps : INPUT_STEPS;
  return [...set, ...INPUT_STEPS.filter((s) => !set.includes(s)), "review"];
}

// 승부차기 칸을 보여 줄지: 토너먼트(무승부면 필수)·승강전(선택)
export const pkAllowed = (m: Match) => m.stageType === "knockout" || m.stageType === "promotion";
export const pkRequired = (m: Match, s: InputState) =>
  m.stageType === "knockout" && !s.forfeit && s.homeScore !== null && s.homeScore === s.awayScore;

// 명단(선수 표 + 이 대회의 이전 득점·카드 기록)에서 팀·배번으로 이름 찾기
export function lookupName(roster: RosterEntry[], team: string, number: string): string | null {
  const n = number.trim();
  if (!n) return null;
  const hits = [...new Set(roster.filter((r) => r.team === team && r.number === n).map((r) => r.name))];
  return hits.length === 1 ? hits[0] : null; // 같은 배번에 이름이 여럿이면 자동으로 채우지 않는다
}

export interface Check { level: "error" | "warn"; text: string }

// 확정 전 검사. error는 확정을 막고(서버도 같은 검사를 한다), warn은 종이와 대조해 보라는 안내.
export function checkInput(m: Match, s: InputState, roster: RosterEntry[]): Check[] {
  const out: Check[] = [];
  const err = (text: string) => out.push({ level: "error", text });
  const warn = (text: string) => out.push({ level: "warn", text });
  const teams = [m.home, m.away];

  if (s.homeScore === null || s.awayScore === null) err("스코어를 넣어 주세요.");
  if (s.forfeit && !((s.homeScore === 3 && s.awayScore === 0) || (s.homeScore === 0 && s.awayScore === 3))) err("몰수 경기의 공식 스코어는 3:0입니다.");
  if ((s.homePk === null) !== (s.awayPk === null)) err("승부차기는 두 팀 다 넣어 주세요.");
  if (s.homePk !== null && !pkAllowed(m)) err("이 경기에는 승부차기가 없습니다.");
  if (s.homePk !== null && s.homeScore !== s.awayScore) err("승부차기는 스코어가 같을 때만 넣습니다.");
  if (s.homePk !== null && s.homePk === s.awayPk) err("승부차기 스코어가 같으면 승자를 정할 수 없습니다.");
  if (pkRequired(m, s) && s.homePk === null) err("토너먼트 무승부는 승부차기 결과가 필요합니다.");

  for (const g of s.goals) {
    if (!teams.includes(g.team)) err("이 경기 팀이 아닌 득점 기록이 있습니다.");
    if (!g.name.trim()) err(`이름이 빈 득점이 있습니다${g.number ? ` (배번 ${g.number})` : ""}. 모르면 '미상'으로 적어 주세요.`);
  }
  for (const c of s.cards) if (!teams.includes(c.team)) err("이 경기 팀이 아닌 카드 기록이 있습니다.");

  if (!s.forfeit && s.homeScore !== null && s.awayScore !== null) {
    const h = s.goals.filter((g) => g.team === m.home).length;
    const a = s.goals.filter((g) => g.team === m.away).length;
    if (h !== s.homeScore || a !== s.awayScore) err(`득점 기록 합(${h} : ${a})이 스코어(${s.homeScore} : ${s.awayScore})와 다릅니다.`);
  }

  // 같은 선수 경고 2장인데 퇴장이 없으면 누락 가능성만 알린다 (자동으로 퇴장을 만들지 않는다)
  const key = (c: InputCard) => `${c.team}|${c.number || c.name}`;
  const yellows = new Map<string, number>();
  for (const c of s.cards) if (c.card === "경고" && (c.number || c.name)) yellows.set(key(c), (yellows.get(key(c)) ?? 0) + 1);
  for (const [k, n] of yellows) {
    if (n >= 2 && !s.cards.some((c) => c.card === "퇴장" && key(c) === k)) {
      const [team, who] = k.split("|");
      warn(`${team} ${who} 선수 경고 ${n}장인데 퇴장 기록이 없습니다. 종이 기록지를 확인해 주세요.`);
    }
  }

  // 명단에 없는 배번 (명단을 쓰는 팀만. 명단이 비어 있는 팀은 안내하지 않는다)
  const registered = (team: string) => roster.some((r) => r.team === team && r.registered);
  const people = [
    ...s.goals.map((g) => ({ team: g.ownGoal ? other(m, g.team) : g.team, number: g.number })),
    ...s.cards.map((c) => ({ team: c.team, number: c.number })),
  ];
  const missing = new Set<string>();
  for (const p of people) {
    if (p.number && registered(p.team) && !roster.some((r) => r.team === p.team && r.registered && r.number === p.number)) missing.add(`${p.team} ${p.number}번`);
  }
  for (const x of missing) warn(`명단에 없는 배번: ${x}`);
  return out;
}

const other = (m: Match, team: string) => (team === m.home ? m.away : m.home);

// 확정하면서 명단에 추가할 수 있는 선수 후보 (명단에 같은 팀·배번·이름이 없는 사람). 자책골은 상대 팀 선수.
export function newPlayerCandidates(m: Match, s: InputState, roster: RosterEntry[]) {
  const seen = new Set<string>();
  const out: { team: string; number: string; name: string }[] = [];
  const add = (team: string, number: string, name: string) => {
    const n = name.trim();
    if (!n || n === "미상") return;
    const k = `${team}|${number}|${n}`;
    if (seen.has(k) || roster.some((r) => r.registered && r.team === team && r.name === n && r.number === number)) return;
    seen.add(k);
    out.push({ team, number, name: n });
  };
  for (const g of s.goals) {
    add(g.ownGoal ? other(m, g.team) : g.team, g.number, g.name);
    if (g.assistName) add(g.team, g.assistNumber, g.assistName);
  }
  for (const c of s.cards) add(c.team, c.number, c.name);
  if (s.mom.name && s.mom.team) add(s.mom.team, s.mom.number, s.mom.name);
  return out;
}

// confirm_match_draft에 보낼 값
export function toPayload(s: InputState, newPlayers: { team: string; number: string; name: string }[]) {
  const blank = (v: string) => v.trim() || null;
  return {
    home_score: s.homeScore, away_score: s.awayScore,
    home_pk: s.homePk, away_pk: s.awayPk,
    forfeit: s.forfeit,
    original_home_score: s.forfeit ? s.originalHomeScore : null,
    original_away_score: s.forfeit ? s.originalAwayScore : null,
    zdp_team: blank(s.mom.name) ? blank(s.mom.team) : null,
    zdp_number: blank(s.mom.name) ? blank(s.mom.number) : null,
    zdp_name: blank(s.mom.name),
    note: blank(s.note),
    goals: s.goals.map((g) => ({
      id: g.id, team: g.team, player: g.name.trim(), goals: 1, shirt_number: blank(g.number), minute: blank(g.minute),
      own_goal: g.ownGoal, assist: g.ownGoal ? null : blank(g.assistName), assist_number: g.ownGoal ? null : blank(g.assistNumber),
    })),
    cards: s.cards.map((c) => ({ id: c.id, team: c.team, player: blank(c.name), shirt_number: blank(c.number), card: c.card, minute: blank(c.minute) })),
    new_players: newPlayers.map((p) => ({ team: p.team, name: p.name, shirt_number: blank(p.number) })),
  };
}

// 분 순서로 정렬 (화면 표시용). "45+2" 같은 추가시간, 연세배 기록지처럼 시각("18:54")으로 적은 것도 처리
export function minuteKey(minute: string): number {
  const clock = minute.match(/^(\d{1,2}):(\d{2})$/);
  if (clock) return Number(clock[1]) * 60 + Number(clock[2]);
  const m = minute.match(/^(\d+)(?:\s*\+\s*(\d+))?/);
  return m ? Number(m[1]) + (m[2] ? Number(m[2]) / 100 : 0) : 999;
}
