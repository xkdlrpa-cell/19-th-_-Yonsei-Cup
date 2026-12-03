import { describe, expect, it } from "vitest";
import { loadTournamentFromCsv } from "./data";
import { computePlayerRecords, computeTeamRecords, hasAssistData, rankPlayers, sortTeams, teamLeaders } from "./records";
import type { Goal } from "./types";

const t = loadTournamentFromCsv("19");

describe("팀 기록 (19회 실제 데이터)", () => {
  const rows = computeTeamRecords(t.teams, t.matches, t.cards);
  it("몰수 경기(GS3-7)는 득점·실점·경기 수에서 빠진다", () => {
    const counted = t.matches.filter((m) => m.homeScore !== null && !m.forfeit && !m.excluded);
    expect(rows.reduce((n, r) => n + r.played, 0)).toBe(counted.length * 2);
    expect(rows.reduce((n, r) => n + r.gf, 0)).toBe(counted.reduce((n, m) => n + m.homeScore! + m.awayScore!, 0));
    expect(rows.reduce((n, r) => n + r.gf, 0)).toBe(rows.reduce((n, r) => n + r.ga, 0));
  });
  it("팀 카드 합 = 카드 기록 수", () => {
    expect(rows.reduce((n, r) => n + r.yellow + r.red, 0)).toBe(t.cards.length);
  });
  it("정렬: 같은 값은 같은 순위, 실점은 경기당 적은 순", () => {
    const gf = sortTeams(rows, "gf");
    for (let i = 1; i < gf.length; i++) {
      expect(gf[i].gf).toBeLessThanOrEqual(gf[i - 1].gf);
      if (gf[i].gf === gf[i - 1].gf) expect(gf[i].rank).toBe(gf[i - 1].rank);
    }
    const ga = sortTeams(rows, "ga");
    for (let i = 1; i < ga.length; i++) expect(ga[i].ga / ga[i].played).toBeGreaterThanOrEqual(ga[i - 1].ga / ga[i - 1].played);
  });
  it("요약 카드 4개", () => {
    expect(teamLeaders(rows, t.matches).map((l) => l.label)).toEqual(["최다 득점", "최소 실점 (경기당)", "최다 무실점 경기", "대회 총 득점"]);
  });
});

describe("선수 기록", () => {
  it("19회는 도움 기록이 없다 → 도움 칸 숨김", () => expect(hasAssistData(t.goals)).toBe(false));
  it("이름 없이 적힌 카드('(이름 미기재)')는 선수 기록에 행으로 나오지 않는다", () => {
    const ps = computePlayerRecords(t.goals, t.cards, t.matches);
    expect(ps.some((p) => p.player.startsWith("("))).toBe(false);
    expect(t.cards.some((c) => c.player === "(이름 미기재)")).toBe(true); // 데이터에는 있다 (팀 기록에는 들어감)
  });
  it("득점 합 = 자책골 뺀 득점, ZDP 합 = ZDP 있는 경기 수", () => {
    const ps = computePlayerRecords(t.goals, t.cards, t.matches);
    expect(ps.reduce((n, p) => n + p.goals, 0)).toBe(t.goals.filter((g) => !g.ownGoal).reduce((n, g) => n + g.goals, 0));
    expect(ps.reduce((n, p) => n + p.zdp, 0)).toBe(t.matches.filter((m) => m.zdp).length);
  });
  it("도움·공격포인트: 자책골 도움은 세지 않고, 공격P 동률이면 득점 많은 선수 먼저", () => {
    const g = (player: string, assist: string | null, ownGoal = false): Goal =>
      ({ matchId: "X", team: "A", player, goals: 1, shirtNumber: null, minute: null, ownGoal, assist, assistNumber: null });
    const goals = [g("가", "나"), g("가", "나"), g("나", null), g("다", "가", true)];
    expect(hasAssistData(goals)).toBe(true);
    const ps = computePlayerRecords(goals, [], []);
    const pts = rankPlayers(ps, "points");
    expect(pts.map((p) => [p.player, p.goals, p.assists, p.points, p.rank])).toEqual([["나", 1, 2, 3, 1], ["가", 2, 0, 2, 2]]);
    expect(pts.find((p) => p.player === "가")!.assists).toBe(0);
  });
});
