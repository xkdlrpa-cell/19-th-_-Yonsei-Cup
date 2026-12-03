// 확정된 경기 기록 → 인스타 게시용 텍스트. 운영진이 복사해서 기존 디자인·캡션에 붙여 쓴다.
// 기록에 있는 것만 쓴다: 도움은 기록이 있을 때만, MOM은 입력됐을 때만, 분이 없으면 이름만.
import type { Goal, Match } from "./types";
import { minuteKey } from "./match-input";

// 숫자만 적힌 분("25", "45+2")에만 ' 를 붙인다. 시각("18:54")·"전반 20'" 같은 표기는 그대로
const fmtMin = (m: string | null) => (!m ? "" : /^\d+(\s*\+\s*\d+)?$/.test(m.trim()) ? ` ${m.trim()}'` : ` ${m.trim()}`);

function scorerLine(g: Goal, opponent: string): string {
  const who = `${g.shirtNumber ? `${g.shirtNumber} ` : ""}${g.player}`;
  const og = g.ownGoal ? ` (자책골${opponent ? ` · ${opponent}` : ""})` : "";
  const assist = !g.ownGoal && g.assist ? ` (도움 ${g.assistNumber ? `${g.assistNumber} ` : ""}${g.assist})` : "";
  const times = g.goals > 1 ? ` ×${g.goals}` : "";
  return `${who}${fmtMin(g.minute)}${times}${og}${assist}`;
}

export function matchPostText(m: Match, goals: Goal[], pomLabel = "MOM"): string {
  if (m.homeScore === null || m.awayScore === null) return "";
  const lines: string[] = [];
  const pk = m.homePk !== null ? ` (승부차기 ${m.homePk}:${m.awayPk})` : "";
  lines.push(`${m.home} ${m.homeScore} : ${m.awayScore} ${m.away}${pk}${m.forfeit ? " · 몰수" : ""}`);
  if (!m.forfeit) {
    for (const team of [m.home, m.away]) {
      const opp = team === m.home ? m.away : m.home;
      const gs = goals.filter((g) => g.matchId === m.id && g.team === team).sort((a, b) => minuteKey(a.minute ?? "") - minuteKey(b.minute ?? ""));
      if (gs.length) lines.push(`득점 ${team}: ${gs.map((g) => scorerLine(g, opp)).join(", ")}`);
    }
  }
  if (m.zdp?.name) lines.push(`${pomLabel} ${m.zdp.team ? `${m.zdp.team} ` : ""}${m.zdp.number ? `${m.zdp.number} ` : ""}${m.zdp.name}`);
  return lines.join("\n");
}

// 경기일 하나 (확정된 경기만). heading 예: "2026 S리그 7라운드 · 2026.10.25"
export function dayPostText(heading: string, matches: Match[], goals: Goal[], pomLabel = "MOM"): string {
  const done = matches.filter((m) => m.homeScore !== null);
  if (!done.length) return "";
  return [heading, ...done.map((m) => matchPostText(m, goals, pomLabel))].join("\n\n");
}
