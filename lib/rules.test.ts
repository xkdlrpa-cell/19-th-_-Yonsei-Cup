// 실제 19회 대진에 맞춘 테스트만으로는 부족하다는 검수 지적에 따라, 규정 단계별 가상 케이스로 검증한다.
import { describe, expect, it } from "vitest";
import { computeGroupStandings } from "./standings";
import { expectedQuarterFinals, groupSlot } from "./bracket";
import { computeScorers, goalCoverage } from "./scorers";
import { assembleTournament } from "./assemble";
import type { Card, Match, Team } from "./types";

let seq = 0;
function mk(home: string, away: string, hs: number | null, as: number | null, extra: Partial<Match> = {}): Match {
  return {
    id: `T-${++seq}`, date: "2027-11-01", time: null, stage: "조별리그", stageType: "group", round: null, venue: null, division: null, group: "X",
    home, away, homeScore: hs, awayScore: as, homePk: null, awayPk: null,
    forfeit: false, originalHomeScore: null, originalAwayScore: null, excluded: false, excludedReason: null,
    homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0, zdp: null, source: null, note: null,
    updatedBy: null, updatedAt: null, ...extra,
  };
}
const teams = (names: string[], group = "X"): Team[] => names.map((name) => ({ name, group, affiliation: null }));
const order = (rows: { team: string }[]) => rows.map((r) => r.team);
const table = (ms: Match[], cards: Card[] = [], manual: Record<string, string[]> = {}) => {
  const t = assembleTournament({ id: "t", name: "t", teams: teams(["P", "Q", "R"]), matches: ms, goals: [], cards, manualOrder: manual });
  return { t, s: computeGroupStandings(t.teams, t.matches, manual) };
};
const card = (matchId: string, team: string, c: "경고" | "퇴장"): Card => ({ matchId, team, card: c, player: null, shirtNumber: null, minute: null });

describe("순위 기준 단계별", () => {
  it("1) 승점이 가장 먼저다 (골득실이 더 좋아도 승점이 낮으면 아래)", () => {
    const { s } = table([mk("P", "R", 1, 0), mk("Q", "R", 9, 0), mk("P", "Q", 1, 0)]);
    expect(order(s.X)).toEqual(["P", "Q", "R"]); // P 6점 +2, Q 3점 +8
  });

  it("2) 승점이 같으면 골득실", () => {
    const { s } = table([mk("P", "R", 1, 0), mk("Q", "R", 3, 0), mk("P", "Q", 1, 1)]);
    expect(order(s.X)).toEqual(["Q", "P", "R"]); // 둘 다 4점, Q +3 / P +1
  });

  it("3) 골득실도 같으면 다득점", () => {
    const { s } = table([mk("P", "R", 1, 0), mk("Q", "R", 2, 1), mk("P", "Q", 1, 1)]);
    expect(order(s.X)).toEqual(["Q", "P", "R"]); // 둘 다 4점 +1, Q 3득 / P 2득
  });

  it("4) 다득점도 같으면 페어플레이 (경고 −1, 퇴장 −3)", () => {
    const ms = [mk("P", "R", 1, 0), mk("Q", "R", 1, 0), mk("P", "Q", 1, 1)];
    const { s } = table(ms, [card(ms[2].id, "P", "퇴장"), card(ms[2].id, "Q", "경고"), card(ms[2].id, "Q", "경고")]);
    expect(order(s.X).slice(0, 2)).toEqual(["Q", "P"]); // Q −2, P −3
    expect(s.X.find((r) => r.team === "P")!.fairPlay).toBe(-3);
  });

  it("5) 페어플레이까지 같으면 완전 동률로 표시하고 8강 자리를 잠근다", () => {
    const ms = [mk("P", "R", 1, 0), mk("Q", "R", 1, 0), mk("P", "Q", 1, 1)];
    const { t, s } = table(ms);
    expect(s.X[0].tiedWith).toEqual([s.X[1].team]);
    expect(groupSlot(s, t.matches, "X", 1)).toMatchObject({ locked: true });
    expect(groupSlot(s, t.matches, "X", 2)).toMatchObject({ locked: true });
    expect(groupSlot(s, t.matches, "X", 3)).toMatchObject({ locked: false, team: "R" });
  });

  it("6) 운영진이 순위를 지정하면 잠금이 풀리고 지정 순서를 따른다", () => {
    const ms = [mk("P", "R", 1, 0), mk("Q", "R", 1, 0), mk("P", "Q", 1, 1)];
    const { t, s } = table(ms, [], { X: ["Q", "P"] });
    expect(order(s.X)).toEqual(["Q", "P", "R"]);
    expect(groupSlot(s, t.matches, "X", 1)).toEqual({ locked: false, team: "Q" });
  });

  it("결과 미입력 경기가 남은 조는 8강 자리를 잠근다", () => {
    const { t, s } = table([mk("P", "R", 1, 0), mk("Q", "R", null, null), mk("P", "Q", 1, 0)]);
    expect(groupSlot(s, t.matches, "X", 1)).toMatchObject({ locked: true, reason: expect.stringContaining("미입력") });
  });
});

describe("몰수·순위 제외", () => {
  it("몰수 경기는 공식 스코어 3:0으로 계산하고 실제 스코어는 순위에 쓰지 않는다", () => {
    // Q가 실제로는 2:1로 이겼지만 몰수패 → 공식 0:3
    const { s } = table([mk("P", "Q", 3, 0, { forfeit: true, originalHomeScore: 1, originalAwayScore: 2 })]);
    const p = s.X.find((r) => r.team === "P")!, q = s.X.find((r) => r.team === "Q")!;
    expect([p.points, p.gf, p.ga, q.points, q.gf]).toEqual([3, 3, 0, 0, 0]);
  });

  it("순위 제외 표시한 경기는 양 팀 기록 모두에서 빠진다 (실격 수동 처리)", () => {
    const { s } = table([mk("P", "Q", 2, 1, { excluded: true }), mk("Q", "R", 1, 0)]);
    const p = s.X.find((r) => r.team === "P")!, q = s.X.find((r) => r.team === "Q")!;
    expect([p.played, p.points, q.played, q.lost, q.points]).toEqual([0, 0, 1, 0, 3]);
  });

  it("조당 팀 수가 4팀이어도 계산된다", () => {
    const t = teams(["P", "Q", "R", "S"]);
    const s = computeGroupStandings(t, [mk("P", "Q", 1, 0), mk("R", "S", 2, 0)]);
    expect(s.X).toHaveLength(4);
    expect(order(s.X).slice(0, 2)).toEqual(["R", "P"]);
  });

  it("8강은 A–B, C–D, E–F, G–H 고정, 1위부는 1위끼리·2위부는 2위끼리", () => {
    const groups = ["A", "B", "C", "D", "E", "F", "G", "H"];
    const all = groups.flatMap((g) => teams([`${g}1`, `${g}2`, `${g}3`], g));
    const ms = groups.flatMap((g) => [mk(`${g}1`, `${g}2`, 1, 0, { group: g }), mk(`${g}2`, `${g}3`, 1, 0, { group: g }), mk(`${g}1`, `${g}3`, 1, 0, { group: g })]);
    const qf = expectedQuarterFinals(computeGroupStandings(all, ms), ms);
    expect(qf[0].games.map((g) => g.slots.map((x) => x.team))).toEqual([["A1", "B1"], ["C1", "D1"], ["E1", "F1"], ["G1", "H1"]]);
    expect(qf[1].games[3].slots.map((x) => x.team)).toEqual(["G2", "H2"]);
  });
});

describe("득점 집계", () => {
  const ms = [mk("P", "Q", 2, 1), mk("P", "R", 1, 0), mk("Q", "R", 3, 0, { forfeit: true })];
  const g = (matchId: string, team: string, player: string, ownGoal = false) => ({ matchId, team, player, goals: 1, shirtNumber: null, minute: null, ownGoal, assist: null, assistNumber: null });
  const goals = [g(ms[0].id, "P", "김"), g(ms[0].id, "P", "자책", true), g(ms[0].id, "Q", "이")];

  it("자책골은 스코어 합계엔 포함, 득점 순위에선 제외", () => {
    expect(computeScorers(goals).map((r) => r.player).sort()).toEqual(["김", "이"]);
  });

  it("득점자 기록 범위: 스코어와 합이 맞는 경기만 '확보', 몰수 경기는 분모에서 제외", () => {
    expect(goalCoverage(ms, goals)).toEqual({ complete: 1, total: 2, missing: [ms[1].id] });
  });
});

import { validateMatch } from "./validate";
describe("운영진 입력 검증", () => {
  const ko = (extra: Partial<Match>) => mk("P", "Q", 1, 1, { stage: "8강", stageType: "knockout", division: "1위부", group: null, ...extra });
  it("몰수는 3:0 / 0:3만 허용", () => {
    expect(validateMatch(mk("P", "Q", 2, 1, { forfeit: true })).errors).toHaveLength(1);
    expect(validateMatch(mk("P", "Q", 0, 3, { forfeit: true })).errors).toHaveLength(0);
  });
  it("토너먼트 무승부는 승부차기 필수, 승부차기 동점 불가, 조별리그 승부차기 불가", () => {
    expect(validateMatch(ko({})).errors.join()).toContain("승부차기");
    expect(validateMatch(ko({ homePk: 4, awayPk: 4 })).errors.join()).toContain("같으면");
    expect(validateMatch(ko({ homePk: 5, awayPk: 4 })).errors).toHaveLength(0);
    expect(validateMatch(mk("P", "Q", 1, 1, { homePk: 5, awayPk: 4 })).errors.join()).toContain("조별리그");
  });
  it("음수·한쪽만 입력·사유 없는 순위 제외는 막는다", () => {
    expect(validateMatch(mk("P", "Q", -1, 0)).errors.length).toBeGreaterThan(0);
    expect(validateMatch(mk("P", "Q", 1, null)).errors.length).toBeGreaterThan(0);
    expect(validateMatch(mk("P", "Q", 1, 0, { excluded: true })).errors.join()).toContain("사유");
  });
  it("득점자 합계가 스코어와 다르면 저장은 되지만 경고", () => {
    const r = validateMatch(mk("P", "Q", 2, 0), { home: 1, away: 0 });
    expect([r.errors.length, r.warnings.length]).toEqual([0, 1]);
  });
});

import { formOf, podium, upcomingMatches } from "./summary";
describe("홈·순위표 요약", () => {
  it("결승·3위전에서 우승·준우승·3위를 뽑고, 결승 전이면 비워 둔다", () => {
    const f = mk("P", "Q", 1, 1, { stage: "결승", stageType: "knockout", division: "1위부", group: null, homePk: 4, awayPk: 5 });
    const t3 = mk("R", "S", 2, 0, { stage: "3위결정전", stageType: "knockout", division: "1위부", group: null });
    expect(podium([f, t3])[0]).toMatchObject({ champion: "Q", runnerUp: "P", third: "R" });
    expect(podium([])[1]).toMatchObject({ champion: null });
  });
  it("최근 경기 결과는 시간 순서, 순위 제외 경기는 빠진다", () => {
    const ms = [mk("P", "Q", 2, 0, { date: "2027-11-03" }), mk("R", "P", 1, 1, { date: "2027-11-01" }), mk("P", "S", 0, 1, { date: "2027-11-05", excluded: true })];
    expect(formOf("P", ms).map((f) => f.result)).toEqual(["D", "W"]);
  });
  it("다음 경기는 미입력·미몰수 경기만", () => {
    expect(upcomingMatches([mk("P", "Q", null, null), mk("P", "R", 1, 0)]).length).toBe(1);
  });
});
