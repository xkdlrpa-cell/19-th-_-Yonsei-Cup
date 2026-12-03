import { describe, expect, it } from "vitest";
import { dayPostText, matchPostText } from "./post-text";
import type { Goal, Match } from "./types";

const match = (o: Partial<Match> = {}): Match => ({
  id: "R1-1", date: "2026-03-22", time: null, stage: "1라운드", stageType: "league", round: 1, venue: null, division: null, group: null,
  home: "A", away: "B", homeScore: 2, awayScore: 1, homePk: null, awayPk: null, forfeit: false,
  originalHomeScore: null, originalAwayScore: null, excluded: false, excludedReason: null,
  homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0, zdp: null, source: null, note: null, updatedBy: null, updatedAt: null, ...o,
});
const g = (o: Partial<Goal>): Goal => ({ id: 1, matchId: "R1-1", team: "A", player: "가", goals: 1, shirtNumber: null, minute: null, ownGoal: false, assist: null, assistNumber: null, ...o });

describe("게시용 텍스트", () => {
  it("분 순서, 배번, 자책골, 도움은 있을 때만, MOM", () => {
    const m = match({ zdp: { team: "A", number: "9", name: "가" } });
    const t = matchPostText(m, [g({ minute: "43", player: "나", shirtNumber: "7", assist: "가", assistNumber: "9" }), g({ minute: "25", player: "가", shirtNumber: "9" }), g({ team: "B", player: "다", minute: "60", ownGoal: true })]);
    expect(t).toBe("A 2 : 1 B\n득점 A: 9 가 25', 7 나 43' (도움 9 가)\n득점 B: 다 60' (자책골 · A)\nMOM A 9 가");
  });
  it("결과 없는 경기는 빼고, 몰수는 득점 줄 없음", () => {
    const t = dayPostText("1라운드", [match({ forfeit: true, homeScore: 3, awayScore: 0 }), match({ id: "R1-2", homeScore: null, awayScore: null })], [g({})]);
    expect(t).toBe("1라운드\n\nA 3 : 0 B · 몰수");
    expect(dayPostText("x", [match({ homeScore: null, awayScore: null })], [])).toBe("");
  });
  it("시각 표기와 승부차기", () => {
    expect(matchPostText(match({ homeScore: 1, awayScore: 1, homePk: 4, awayPk: 3 }), [g({ minute: "18:54" }), g({ team: "B", minute: "19:03" })], "ZDP"))
      .toBe("A 1 : 1 B (승부차기 4:3)\n득점 A: 가 18:54\n득점 B: 가 19:03");
  });
});
