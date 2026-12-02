import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { loadTournamentFromCsv } from "./data";
import { parseCsv } from "./csv";
import { computeGroupStandings } from "./standings";
import { expectedQuarterFinals } from "./bracket";
import { goalCoverage } from "./scorers";

const t = loadTournamentFromCsv("19");
const standings = computeGroupStandings(t.teams, t.matches, t.manualOrder);

describe("제19회 자동 순위 검증", () => {
  it("인스타 기준 조별순위 CSV와 순위·승점·득실이 전부 같다", () => {
    const ref = parseCsv(fs.readFileSync("data/19/standings_reference.csv", "utf8"));
    for (const r of ref) {
      const row = standings[r["조"]].find((x) => x.team === r["팀"])!;
      expect({ team: row.team, rank: row.rank, pts: row.points, gd: row.gd, gf: row.gf, p: row.played })
        .toEqual({ team: r["팀"], rank: +r["순위"], pts: +r["승점"], gd: +r["득실"], gf: +r["득점"], p: +r["경기"] });
    }
  });

  it("자동 계산한 8강 대진이 실제로 열린 8강 16팀·대진과 같다", () => {
    for (const div of expectedQuarterFinals(standings, t.matches)) {
      for (const g of div.games) {
        const actual = t.matches.find((m) => m.id === g.id)!;
        expect([actual.home, actual.away].sort()).toEqual(g.slots.map((s) => s.team).sort());
      }
    }
  });

  it("자동으로 못 가린 동률(페어플레이까지 동일)이 1·2위 안에 없다", () => {
    for (const list of Object.values(standings)) {
      for (const r of list.slice(0, 2)) expect(r.tiedWith).toEqual([]);
    }
  });

  it("몰수 경기(GS3-7)는 3:0 승리로 반영된다", () => {
    const u2 = standings.H.find((r) => r.team === "U2 S")!;
    expect([u2.rank, u2.won, u2.gf, u2.ga, u2.points]).toEqual([1, 2, 13, 1, 6]);
  });

  it("득점 기록 합계가 기록지 있는 경기의 스코어와 같다 (자책골 포함)", () => {
    const ids = new Set(t.goals.map((g) => g.matchId));
    expect(ids.size).toBe(28);
    const cov = goalCoverage(t.matches, t.goals);
    expect(cov).toMatchObject({ complete: 28, total: 38 }); // 39경기 중 몰수 1경기는 분모 제외
    for (const id of ids) expect(cov.missing).not.toContain(id);
  });

  it("조별 1차전 경고 4장이 페어플레이 점수에 반영돼도 순위는 그대로다", () => {
    expect(t.matches.reduce((n, m) => n + m.homeYellow + m.awayYellow + m.homeRed + m.awayRed, 0)).toBe(24);
    const fp = Object.fromEntries(Object.values(standings).flat().filter((r) => r.fairPlay !== 0).map((r) => [r.team, r.fairPlay]));
    expect(fp).toEqual({ "FC 세브란스": -1, "FC VERDE": -1, "발유": -1, "FC 포르자": -1 });
  });

  it("조당 팀 수가 달라도 계산된다 (H조 2팀)", () => {
    expect(standings.H).toHaveLength(2);
    expect(standings.A).toHaveLength(3);
  });
});
