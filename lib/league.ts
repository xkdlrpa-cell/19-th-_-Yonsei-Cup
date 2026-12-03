import type { Tournament } from "./types";
import type { TournamentRules } from "./tournament-rules";

// 풀리그 대회의 기록·순위 집계 범위: 리그 경기만. 승강전·플레이오프와 그 상대(다른 리그 팀)는 뺀다.
// 일정·결과 화면은 전체 경기를 그대로 보여 준다. 연세배형 대회는 그대로 돌려준다.
export function statsScope(t: Tournament, rules: TournamentRules): Tournament {
  if (rules.format !== "league") return t;
  // 순위에서 제외한 경기(중도 이탈 팀 경기 등)는 개인·팀 기록에서도 뺀다. 일정·결과 화면에는 그대로 보인다
  const matches = t.matches.filter((m) => m.stageType === "league" && !m.excluded);
  const ids = new Set(matches.map((m) => m.id));
  const names = new Set(matches.flatMap((m) => [m.home, m.away]));
  return {
    ...t,
    teams: t.teams.filter((x) => names.has(x.name)),
    matches,
    goals: t.goals.filter((g) => ids.has(g.matchId)),
    cards: t.cards.filter((c) => ids.has(c.matchId)),
  };
}

// 경기별 수훈선수 표기 (연세배 ZDP, 일반 리그 MOM)
export const pomLabel = (rules: TournamentRules) => rules.playerOfMatchLabel ?? "ZDP";

// 경기 카드·목록에 붙는 단계 표시
export function stageLabel(m: { stageType: string; stage: string; group: string | null; division: string | null; round: number | null }) {
  if (m.stageType === "group") return `${m.group}조`;
  if (m.stageType === "league") return m.round ? `${m.round}R` : m.stage;
  if (m.stageType === "promotion") return m.stage;
  return `${m.division} ${m.stage}`;
}
