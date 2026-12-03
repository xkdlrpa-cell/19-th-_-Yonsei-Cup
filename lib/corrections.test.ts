import { describe, expect, it } from "vitest";
import { correctionFromRow, correctionNoticeText, correctionsOf, kstDay } from "./corrections";

describe("정정 이력", () => {
  it("한국 날짜로 표시 (UTC 밤 = 다음 날)", () => {
    expect(kstDay("2026-12-02T16:30:00Z")).toBe("12/3");
    expect(kstDay("2026-12-03T01:00:00Z")).toBe("12/3");
  });

  it("경기별로 최근 정정이 앞", () => {
    const all = [
      correctionFromRow({ match_id: "R1-1", category: "기타", lines: ["a"], created_at: "2026-12-01T00:00:00Z" }),
      correctionFromRow({ match_id: "R1-2", category: "기타", lines: ["b"], created_at: "2026-12-02T00:00:00Z" }),
      correctionFromRow({ match_id: "R1-1", category: "오입력", lines: ["c"], created_at: "2026-12-03T00:00:00Z" }),
    ];
    expect(correctionsOf(all, "R1-1").map((c) => c.lines[0])).toEqual(["c", "a"]);
    expect(correctionsOf(undefined, "R1-1")).toEqual([]);
  });

  it("안내 글: 경기·바뀐 내용·사유·날짜·공식 기록 주소", () => {
    const text = correctionNoticeText({
      tournament: "테스트 리그",
      m: { id: "R6-1", date: "2026-10-25", round: 6, stage: "리그", home: "A팀", away: "B팀", homeScore: 2, awayScore: 1 },
      category: "기록 누락", lines: ["도움 추가: 25' 10 가나 (A팀) ← 7 다라"], at: "2026-12-03T03:00:00Z",
      url: "https://example.com/t/sheet?match=R6-1",
    });
    expect(text).toBe([
      "[기록 정정] 테스트 리그",
      "6라운드 A팀 2:1 B팀 (10/25 경기)",
      "· 도움 추가: 25' 10 가나 (A팀) ← 7 다라",
      "정정 사유: 기록 누락",
      "정정일: 12/3",
      "공식 기록: https://example.com/t/sheet?match=R6-1",
    ].join("\n"));
  });
});
