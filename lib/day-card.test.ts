import { describe, expect, it } from "vitest";
import { blockHeight, cardBlocks, paginate } from "./day-card";
import type { Goal, Match } from "./types";

const match = (o: Partial<Match> = {}): Match => ({
  id: "R1-1", date: "2026-03-22", time: null, stage: "1라운드", stageType: "league", round: 1, venue: null, division: null, group: null,
  home: "A", away: "B", homeScore: 2, awayScore: 1, homePk: null, awayPk: null, forfeit: false,
  originalHomeScore: null, originalAwayScore: null, excluded: false, excludedReason: null,
  homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0, zdp: null, source: null, note: null, updatedBy: null, updatedAt: null, ...o,
});
const g = (o: Partial<Goal>): Goal => ({ id: 1, matchId: "R1-1", team: "A", player: "가", goals: 1, shirtNumber: null, minute: null, ownGoal: false, assist: null, assistNumber: null, ...o });

describe("경기일 결과 카드", () => {
  it("확정 경기만, 경기 번호 순, 득점 분 순, 자책 표시, 도움 없음", () => {
    const b = cardBlocks([match({ id: "R1-10" }), match({ id: "R1-2", homeScore: null }), match({ id: "R1-3", zdp: { team: "A", number: "9", name: "가" } })],
      [g({ matchId: "R1-3", minute: "40", player: "나", assist: "x" }), g({ matchId: "R1-3", minute: "5", shirtNumber: "9" }), g({ matchId: "R1-3", team: "B", minute: "60", ownGoal: true, player: "다" })]);
    expect(b.map((x) => x.match.id)).toEqual(["R1-3", "R1-10"]);
    expect(b[0].home).toEqual(["5' 9 가", "40' 나"]);
    expect(b[0].away).toEqual(["60' 다 (자책)"]);
    expect(b[0].mom).toBe("9 가 · A");
  });
  it("몰수는 득점 줄 없음", () => {
    expect(cardBlocks([match({ forfeit: true, homeScore: 3, awayScore: 0 })], [g({})])[0].home).toEqual([]);
  });
  it("넘치면 다음 장으로", () => {
    const blocks = cardBlocks(Array.from({ length: 8 }, (_, i) => match({ id: `R1-${i + 1}` })), []);
    const pages = paginate(blocks);
    expect(pages.flat().length).toBe(8);
    expect(pages.length).toBeGreaterThan(1);
    for (const p of pages) expect(p.reduce((s, b) => s + blockHeight(b), 0) + (p.length - 1) * 20).toBeLessThanOrEqual(1020);
  });
  it("긴 팀 이름만 두 줄로 계산", () => {
    const [short, long] = cardBlocks([match({ home: "가나대 FC ABC" }), match({ id: "R1-2", home: "가나다라마 FC ABCDEFG" })], []);
    expect(blockHeight(long) - blockHeight(short)).toBe(44);
  });
  it("마지막 장만 비지 않게 고르게 나눔, 따옴표 겹치지 않음", () => {
    const blocks = cardBlocks(Array.from({ length: 4 }, (_, i) => match({ id: `R1-${i + 1}` })), Array.from({ length: 3 }, (_, i) => g({ matchId: `R1-${i + 1}`, minute: "전반 20'" })));
    const sizes = paginate(blocks, 700).map((p) => p.length);
    expect(sizes).toEqual([2, 2]);
    expect(blocks[0].home[0]).toBe("전반 20' 가");
    expect(cardBlocks([match()], [g({ minute: "45+2" })])[0].home[0]).toBe("45+2' 가");
  });
});
