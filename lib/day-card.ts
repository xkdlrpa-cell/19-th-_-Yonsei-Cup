// 경기일 결과 카드(인스타 세로 1080×1350) 내용 정리. 이미지 그리기는 app/[slug]/card/day/[date]/route.tsx.
// 기록에 있는 것만 넣는다: 득점자(분·배번·자책골), MOM은 입력됐을 때만. 도움은 넣지 않는다(SUFA 카드와 같게, 빠진 경기가 있을 수 있음).
// 경기가 많으면 한 장에 억지로 줄이지 않고 여러 장으로 나눈다.
import type { Goal, Match } from "./types";
import { minuteKey } from "./match-input";

export interface CardBlock {
  match: Match;
  home: string[]; // 홈팀 득점 줄
  away: string[];
  mom: string | null;
}

// 숫자만 적힌 분("25", "45+2")에만 ' 를 붙인다. 시각("18:54")·"전반 20'" 같은 표기는 그대로
const fmtMin = (m: string | null) => (!m ? "" : /^\d+(\s*\+\s*\d+)?$/.test(m.trim()) ? `${m.trim()}' ` : `${m.trim()} `);
const line = (g: Goal) => `${fmtMin(g.minute)}${g.shirtNumber ? `${g.shirtNumber} ` : ""}${g.player}${g.goals > 1 ? ` ×${g.goals}` : ""}${g.ownGoal ? " (자책)" : ""}`;

export function cardBlocks(matches: Match[], goals: Goal[]): CardBlock[] {
  return matches
    .filter((m) => m.homeScore !== null && m.awayScore !== null)
    .sort((a, b) => ((a.time ?? "") + a.id).localeCompare((b.time ?? "") + b.id, "ko", { numeric: true }))
    .map((m) => {
      const side = (team: string) => (m.forfeit ? [] : goals.filter((g) => g.matchId === m.id && g.team === team)
        .sort((a, b) => minuteKey(a.minute ?? "") - minuteKey(b.minute ?? "")).map(line));
      return { match: m, home: side(m.home), away: side(m.away), mom: m.zdp?.name ? `${m.zdp.number ? `${m.zdp.number} ` : ""}${m.zdp.name}${m.zdp.team ? ` · ${m.zdp.team}` : ""}` : null };
    });
}

// 대략의 높이(픽셀). 그리기 쪽 글자 크기와 맞춰 둔다.
export const CARD = { width: 1080, height: 1350, body: 1020 };
// 팀 이름 칸(폭 330px, 36px 굵은 글씨)에 한 줄로 들어가는지 대략 판단 (실제 그림으로 잰 값):
// 한글 1칸(약 31px), 영문·숫자 0.7칸, 공백 0.3칸, 10.5칸 넘으면 두 줄
const nameWidth = (s: string) => [...s].reduce((w, ch) => w + (/[\uac00-\ud7a3]/.test(ch) ? 1 : ch === " " ? 0.3 : 0.7), 0);
const longName = (s: string) => nameWidth(s) > 10.5;
export function blockHeight(b: CardBlock): number {
  const names = longName(b.match.home) || longName(b.match.away) ? 44 : 0;
  return 144 + names + Math.max(b.home.length, b.away.length) * 36 + (b.mom ? 44 : 0) + (b.match.forfeit || b.match.homePk !== null ? 34 : 0);
}

export function paginate(blocks: CardBlock[], capacity = CARD.body, gap = 20): CardBlock[][] {
  const pages: CardBlock[][] = [];
  let cur: CardBlock[] = [];
  let used = 0;
  for (const b of blocks) {
    const h = blockHeight(b);
    if (cur.length && used + gap + h > capacity) { pages.push(cur); cur = []; used = 0; }
    used += (cur.length ? gap : 0) + h;
    cur.push(b);
  }
  if (cur.length) pages.push(cur);
  return balance(pages, capacity, gap);
}

// 마지막 장만 텅 비지 않게, 같은 장 수 안에서 경기 수를 고르게 나눈다(넘치면 원래대로)
function balance(pages: CardBlock[][], capacity: number, gap: number): CardBlock[][] {
  if (pages.length < 2) return pages;
  const all = pages.flat();
  const k = pages.length;
  const out: CardBlock[][] = [];
  let i = 0;
  for (let p = 0; p < k; p++) {
    const size = Math.ceil((all.length - i) / (k - p));
    out.push(all.slice(i, i + size));
    i += size;
  }
  const fits = out.every((pg) => pg.reduce((s, b) => s + blockHeight(b), 0) + (pg.length - 1) * gap <= capacity);
  return fits ? out : pages;
}
