// 정정 이력(3단계): 이미 확정된 경기를 다시 확정해서 실제 기록이 바뀐 것 1건.
// 공개 화면에는 경기·사유 분류·바뀐 내용(경고·퇴장은 선수 이름 없이)·날짜만 나간다. 고친 사람·내부 메모는 운영진만.
import type { Match } from "./types";

export const CORRECTION_CATEGORIES = ["기록 누락", "오입력", "기록지 대조", "기타"] as const;
export type CorrectionCategory = (typeof CORRECTION_CATEGORIES)[number];

export interface Correction {
  matchId: string;
  category: string;
  lines: string[];
  at: string; // ISO
}

export function correctionFromRow(r: { match_id: string; category: string; lines: unknown; created_at: string }): Correction {
  return { matchId: r.match_id, category: r.category, lines: Array.isArray(r.lines) ? r.lines.map(String) : [], at: r.created_at };
}

// 경기별 정정 목록 (최근 것이 앞)
export function correctionsOf(all: Correction[] | undefined, matchId: string): Correction[] {
  return (all ?? []).filter((c) => c.matchId === matchId).sort((a, b) => b.at.localeCompare(a.at));
}

// 한국 시간 '12/3'
export function kstDay(iso: string): string {
  const d = new Date(new Date(iso).getTime() + 9 * 3600 * 1000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
}

const matchDay = (date: string) => { const [, mo, da] = date.split("-").map(Number); return `${mo}/${da}`; };

// 인스타 캡션·스토리에 붙이는 정정 안내 글
export function correctionNoticeText(o: {
  tournament: string; m: Pick<Match, "id" | "date" | "round" | "stage" | "home" | "away" | "homeScore" | "awayScore">;
  category: string; lines: string[]; at: string; url?: string; demo?: boolean;
}): string {
  const { m } = o;
  const when = m.round ? `${m.round}라운드` : m.stage;
  return [
    `${o.demo ? "[시연용 · 실제 기록 아님] " : ""}[기록 정정] ${o.tournament}`,
    `${when} ${m.home} ${m.homeScore ?? "-"}:${m.awayScore ?? "-"} ${m.away} (${matchDay(m.date)} 경기)`,
    ...o.lines.map((l) => `· ${l}`),
    `정정 사유: ${o.category}`,
    `정정일: ${kstDay(o.at)}`,
    ...(o.url ? [`기록 보기: ${o.url}`] : []),
  ].join("\n");
}
