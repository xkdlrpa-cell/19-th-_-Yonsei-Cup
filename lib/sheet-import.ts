import { parseCsv } from "./csv";
import type { Card, Goal, Match } from "./types";

// 기록지 CSV 가져오기 계획: 붙여 넣은 득점·카드 CSV를 검사하고, DB 함수 import_match_records에 넘길 행을 만든다.
// CSV 형식은 저장소 data/19/goals.csv·cards.csv와 같다 (확인필요·비고 같은 나머지 열은 무시).
//   득점: 경기번호,팀,선수,골,배번,시간,자책골[,도움,도움배번]   (1행 = 1골이 기본, 자책골은 Y, 도움 열은 있을 때만)
//   카드: 경기번호,팀,선수,카드,배번,시간       (카드는 경고/퇴장)
// CSV에 나온 경기는 그 경기의 기존 득점(또는 카드)을 전부 지우고 CSV 내용으로 바꾼다.

export type GoalRow = { match_id: string; team: string; player: string; goals: number; shirt_number: string; minute: string; own_goal: boolean; assist: string; assist_number: string };
export type CardRow = { match_id: string; team: string; player: string; shirt_number: string; card: string; minute: string };

export interface MatchPlan {
  match: Match;
  goals: { home: number; away: number } | null; // 이 경기 득점을 바꾸면 새 팀별 골 수
  cards: number | null; // 이 경기 카드를 바꾸면 새 카드 수
  replacedGoals: number; // 지금 DB에 있어서 지워질 득점 행 수
  replacedCards: number;
  scoreMismatch: boolean;
}

export interface ImportPlan {
  goalRows: GoalRow[];
  cardRows: CardRow[];
  goalMatches: string[];
  cardMatches: string[];
  matches: MatchPlan[];
  errors: string[]; // 하나라도 있으면 반영 불가
  warnings: string[]; // 확인만 하면 되는 것
  uncertain: number; // 확인필요=Y 행 수
}

const need = (rows: Record<string, string>[], cols: string[], label: string, errors: string[]) => {
  if (rows.length === 0) return;
  const missing = cols.filter((c) => !(c in rows[0]));
  if (missing.length) errors.push(`${label} CSV에 ${missing.join(", ")} 열이 없습니다.`);
};

export function planSheetImport(goalsCsv: string, cardsCsv: string, matches: Match[], existing: { goals: Goal[]; cards: Card[] }): ImportPlan {
  const errors: string[] = [];
  const warnings: string[] = [];
  const gRaw = goalsCsv.trim() ? parseCsv(goalsCsv) : [];
  const cRaw = cardsCsv.trim() ? parseCsv(cardsCsv) : [];
  need(gRaw, ["경기번호", "팀", "선수"], "득점", errors);
  need(cRaw, ["경기번호", "팀", "카드"], "카드", errors);
  const byId = new Map(matches.map((m) => [m.id, m]));
  let uncertain = 0;

  const check = (label: string, line: number, r: Record<string, string>) => {
    const m = byId.get(r["경기번호"]);
    if (!m) { errors.push(`${label} ${line}행: 경기번호 '${r["경기번호"]}'가 이 대회에 없습니다.`); return false; }
    if (r["팀"] !== m.home && r["팀"] !== m.away) {
      errors.push(`${label} ${line}행: '${r["팀"]}'은(는) ${m.id}(${m.home} vs ${m.away}) 팀이 아닙니다.`);
      return false;
    }
    if (r["확인필요"] === "Y") uncertain++;
    return true;
  };

  const goalRows: GoalRow[] = [];
  gRaw.forEach((r, i) => {
    if (!check("득점", i + 2, r)) return;
    const n = r["골"] ? Number(r["골"]) : 1;
    if (!Number.isInteger(n) || n < 1) { errors.push(`득점 ${i + 2}행: 골 수 '${r["골"]}'가 1 이상의 정수가 아닙니다.`); return; }
    if (!r["선수"]) { errors.push(`득점 ${i + 2}행: 선수 이름이 비어 있습니다.`); return; }
    const assist = (r["도움"] ?? "").trim();
    if (assist && r["자책골"] === "Y") warnings.push(`득점 ${i + 2}행: 자책골에 도움이 적혀 있습니다 (도움은 기록에서 빠집니다).`);
    if (assist && n > 1) warnings.push(`득점 ${i + 2}행: 골 ${n}개 행에 도움 1개가 적혀 있습니다. 도움은 1개로 셉니다 (골마다 나눠 적으면 정확합니다).`);
    goalRows.push({ match_id: r["경기번호"], team: r["팀"], player: r["선수"], goals: n, shirt_number: r["배번"] ?? "", minute: r["시간"] ?? "", own_goal: r["자책골"] === "Y",
      assist: r["자책골"] === "Y" ? "" : assist, assist_number: r["자책골"] === "Y" ? "" : (r["도움배번"] ?? "").trim() });
  });

  const cardRows: CardRow[] = [];
  cRaw.forEach((r, i) => {
    if (!check("카드", i + 2, r)) return;
    if (r["카드"] !== "경고" && r["카드"] !== "퇴장") { errors.push(`카드 ${i + 2}행: 카드는 '경고' 또는 '퇴장'이어야 합니다 ('${r["카드"]}').`); return; }
    cardRows.push({ match_id: r["경기번호"], team: r["팀"], player: r["선수"] ?? "", shirt_number: r["배번"] ?? "", card: r["카드"], minute: r["시간"] ?? "" });
  });

  const goalMatches = [...new Set(gRaw.map((r) => r["경기번호"]).filter((id) => byId.has(id)))];
  const cardMatches = [...new Set(cRaw.map((r) => r["경기번호"]).filter((id) => byId.has(id)))];

  const plans: MatchPlan[] = [...new Set([...goalMatches, ...cardMatches])]
    .map((id) => byId.get(id)!)
    .sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")))
    .map((m) => {
      const hasG = goalMatches.includes(m.id);
      const hasC = cardMatches.includes(m.id);
      const gs = goalRows.filter((g) => g.match_id === m.id);
      const goals = hasG
        ? { home: gs.filter((g) => g.team === m.home).reduce((s, g) => s + g.goals, 0), away: gs.filter((g) => g.team === m.away).reduce((s, g) => s + g.goals, 0) }
        : null;
      const scoreMismatch = !!goals && m.homeScore !== null && !m.forfeit && (goals.home !== m.homeScore || goals.away !== m.awayScore);
      if (scoreMismatch) warnings.push(`${m.id}: 득점자 합계 ${goals!.home}:${goals!.away}가 경기 스코어 ${m.homeScore}:${m.awayScore}와 다릅니다.`);
      if (goals && m.homeScore === null) warnings.push(`${m.id}: 아직 결과(스코어)가 입력되지 않은 경기입니다.`);
      return {
        match: m,
        goals,
        cards: hasC ? cardRows.filter((c) => c.match_id === m.id).length : null,
        replacedGoals: hasG ? existing.goals.filter((g) => g.matchId === m.id).length : 0,
        replacedCards: hasC ? existing.cards.filter((c) => c.matchId === m.id).length : 0,
        scoreMismatch,
      };
    });

  const replaced = plans.filter((p) => p.replacedGoals + p.replacedCards > 0);
  if (replaced.length) warnings.push(`${replaced.map((p) => p.match.id).join(", ")}: 이미 입력된 기록이 있어 CSV 내용으로 바뀝니다.`);
  if (gRaw.length + cRaw.length === 0) errors.push("가져올 내용이 없습니다.");

  return { goalRows, cardRows, goalMatches, cardMatches, matches: plans, errors, warnings, uncertain };
}
