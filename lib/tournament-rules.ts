// 대회별 규칙 설정값. DB tournaments.rules(jsonb) / data/<회차>/tournament.json 의 "rules".
// 지금(2단계)은 저장·표시만 하고, 순위·대진 계산이 이 값을 읽는 건 다음 단계(규칙 엔진)에서 한다.
// head_to_head(승자승)·manual(추첨 등)은 자동 계산하지 않는다. 그 앞까지 같으면 운영진이 순서를 고정한다.
export type InputStep = "score" | "goals" | "cards" | "mom";
export const INPUT_STEPS: InputStep[] = ["score", "goals", "cards", "mom"];
export type Tiebreaker = "points" | "goal_diff" | "goals_for" | "most_wins" | "fair_play" | "head_to_head" | "manual";

export interface TournamentRules {
  format: "groups_knockout" | "league" | "knockout"; // 조별리그→토너먼트 / 풀리그 / 단판 토너먼트
  points: { win: number; draw: number; loss: number };
  tiebreakers: Tiebreaker[];
  fairPlay: { yellow: number; red: number } | null; // null이면 페어플레이 점수를 안 쓴다
  forfeit: { winnerScore: number; loserScore: number; voidTeamRecord: boolean };
  // 순위표에 보이는 운영진 지정 단계 이름. 없으면 "승자승·추첨(운영진 지정)"
  manualLabel?: string;
  // 풀리그 순위표 승강 구간 표시. 위에서 promote팀·아래에서 relegate팀
  zones?: { promote: number; promoteLabel: string; relegate: number; relegateLabel: string };
  // 경기별 수훈선수 표기 (연세배 'ZDP', 일반 리그 'MOM')
  playerOfMatchLabel?: string;
  // 모바일 결과 입력 화면 설정. steps: 단계 순서(검토는 항상 마지막), assists: 도움 칸을 처음부터 펼칠지
  // 기록지 양식이 대회마다 달라서 순서만 바꿀 수 있게 둔다. 없으면 기본 순서(스코어→득점→카드→MOM)
  input?: { steps?: InputStep[]; assists?: boolean };
  // 시즌이 끝난 뒤 운영진이 정한 결과(승격·강등·퇴출 등). 순위로 자동 판단하지 않고 공지 그대로 적는다.
  outcome?: SeasonOutcome;
  // 기록 화면 항목별 안내 한 줄(시상 내용 등). 예: { "goals": "득점왕 시상: ..." }
  recordNotes?: Partial<Record<"goals" | "assists" | "points" | "zdp" | "cards", string>>;
  // 토너먼트 동점: extraTimeFromRound 라운드부터 연장 후 승부차기, 그 전은 바로 승부차기. null이면 전부 바로 승부차기
  knockout: { divisions: string[]; extraTimeFromRound: string | null };
}

export type OutcomeKind = "promote" | "relegate" | "expel" | "join" | "note";
export const OUTCOME_KINDS: OutcomeKind[] = ["promote", "relegate", "expel", "join", "note"];
export interface SeasonOutcome {
  title: string; // 예: "2026 시즌 결과"
  items: { kind: OutcomeKind; team: string; text: string }[]; // text: "S리그로 승격 · 승강 PO 승리" 같은 한 줄
  note?: string; // 근거 규정 등 한 줄
}

// 연세배형. 19회까지 코드에 박혀 있던 규칙과 같다.
export const YONSEI_RULES: TournamentRules = {
  format: "groups_knockout",
  points: { win: 3, draw: 1, loss: 0 },
  tiebreakers: ["points", "goal_diff", "goals_for", "fair_play", "manual"],
  fairPlay: { yellow: -1, red: -3 },
  forfeit: { winnerScore: 3, loserScore: 0, voidTeamRecord: false },
  knockout: { divisions: ["1위부", "2위부"], extraTimeFromRound: "4강" },
};

const FORMATS = ["groups_knockout", "league", "knockout"] as const;
const TIEBREAKERS: Tiebreaker[] = ["points", "goal_diff", "goals_for", "most_wins", "fair_play", "head_to_head", "manual"];
const int = (v: unknown, d: number) => (typeof v === "number" && Number.isInteger(v) ? v : d);

// DB에서 온 값은 비어 있거나 일부만 있을 수 있다. 빠진 칸은 연세배형 기본값으로 채운다.
/* eslint-disable @typescript-eslint/no-explicit-any */
export function parseRules(raw: any): TournamentRules {
  const d = YONSEI_RULES;
  const r = raw && typeof raw === "object" ? raw : {};
  const tb = Array.isArray(r.tiebreakers) ? r.tiebreakers.filter((x: unknown): x is Tiebreaker => TIEBREAKERS.includes(x as Tiebreaker)) : [];
  return {
    format: FORMATS.includes(r.format) ? r.format : d.format,
    points: { win: int(r.points?.win, d.points.win), draw: int(r.points?.draw, d.points.draw), loss: int(r.points?.loss, d.points.loss) },
    tiebreakers: tb.length ? tb : d.tiebreakers,
    fairPlay: r.fairPlay === null ? null : { yellow: int(r.fairPlay?.yellow, d.fairPlay!.yellow), red: int(r.fairPlay?.red, d.fairPlay!.red) },
    forfeit: {
      winnerScore: int(r.forfeit?.winnerScore, d.forfeit.winnerScore),
      loserScore: int(r.forfeit?.loserScore, d.forfeit.loserScore),
      voidTeamRecord: typeof r.forfeit?.voidTeamRecord === "boolean" ? r.forfeit.voidTeamRecord : d.forfeit.voidTeamRecord,
    },
    ...(typeof r.manualLabel === "string" ? { manualLabel: r.manualLabel } : {}),
    ...(r.zones && Number.isInteger(r.zones.promote) && Number.isInteger(r.zones.relegate)
      ? { zones: { promote: r.zones.promote, promoteLabel: String(r.zones.promoteLabel ?? "승격"), relegate: r.zones.relegate, relegateLabel: String(r.zones.relegateLabel ?? "강등") } }
      : {}),
    ...(typeof r.playerOfMatchLabel === "string" ? { playerOfMatchLabel: r.playerOfMatchLabel } : {}),
    ...(r.input && typeof r.input === "object"
      ? { input: {
          ...(Array.isArray(r.input.steps) ? { steps: r.input.steps.filter((x: unknown, i: number, a: unknown[]): x is InputStep => INPUT_STEPS.includes(x as InputStep) && a.indexOf(x) === i) } : {}),
          ...(typeof r.input.assists === "boolean" ? { assists: r.input.assists } : {}),
        } }
      : {}),
    ...(r.outcome && Array.isArray(r.outcome.items)
      ? { outcome: {
          title: typeof r.outcome.title === "string" ? r.outcome.title : "시즌 결과",
          items: r.outcome.items
            .filter((x: any) => x && typeof x.team === "string" && OUTCOME_KINDS.includes(x.kind))
            .map((x: any) => ({ kind: x.kind as OutcomeKind, team: x.team, text: typeof x.text === "string" ? x.text : "" })),
          ...(typeof r.outcome.note === "string" ? { note: r.outcome.note } : {}),
        } }
      : {}),
    ...(r.recordNotes && typeof r.recordNotes === "object"
      ? { recordNotes: Object.fromEntries(Object.entries(r.recordNotes).filter(([k, v]) => ["goals", "assists", "points", "zdp", "cards"].includes(k) && typeof v === "string")) }
      : {}),
    knockout: {
      divisions: Array.isArray(r.knockout?.divisions) && r.knockout.divisions.every((x: unknown) => typeof x === "string") ? r.knockout.divisions : d.knockout.divisions,
      extraTimeFromRound: r.knockout?.extraTimeFromRound === null ? null : typeof r.knockout?.extraTimeFromRound === "string" ? r.knockout.extraTimeFromRound : d.knockout.extraTimeFromRound,
    },
  };
}

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0");
const TB_LABEL: Record<Tiebreaker, (r: TournamentRules) => string> = {
  points: (r) => `승점(승${r.points.win}·무${r.points.draw}${r.points.loss ? `·패${r.points.loss}` : ""})`,
  goal_diff: () => "골득실",
  goals_for: () => "다득점",
  fair_play: (r) => (r.fairPlay ? `페어플레이(경고 ${signed(r.fairPlay.yellow)}, 퇴장 ${signed(r.fairPlay.red)})` : "페어플레이"),
  most_wins: () => "다승",
  head_to_head: () => "승자승",
  manual: (r) => r.manualLabel ?? "승자승·추첨(운영진 지정)",
};

const SHORT: Record<Tiebreaker, string> = { points: "승점", goal_diff: "골득실", goals_for: "다득점", most_wins: "다승", fair_play: "페어플레이", head_to_head: "승자승", manual: "운영진 지정" };

// 순위표 위 설명 문장. "승점(승3·무1) → 골득실 → … "
// short: 순위표 위 한 줄용. 괄호 설명과 운영진 지정 단계를 뺀다 ("승점 → 골득실 → 다득점 → 페어플레이")
export const describeTiebreakers = (r: TournamentRules, opts: { short?: boolean } = {}) =>
  r.tiebreakers
    .filter((t) => (t !== "fair_play" || r.fairPlay) && !(opts.short && t === "manual"))
    .map((t) => (opts.short ? SHORT[t] : TB_LABEL[t](r)))
    .join(" → ");
