// 연세배 19회 회귀 기준값. 풀리그 확장 전(2026-12-03) 계산 결과를 스냅샷으로 고정한다.
// 공통 코드를 바꿔도 연세배 순위·득점·기록·대진·시상 결과가 하나라도 바뀌면 이 테스트가 깨진다.
import { describe, expect, it } from "vitest";
import { loadTournamentFromCsv } from "./data";
import { computeGroupStandings } from "./standings";
import { computeScorers, goalCoverage } from "./scorers";
import { computeTeamRecords, computePlayerRecords, teamLeaders } from "./records";
import { expectedQuarterFinals, bracketByDivision } from "./bracket";
import { podium, formOf } from "./summary";

const t = loadTournamentFromCsv("19");

describe("연세배 19회 회귀 기준값", () => {
  it("조별 순위", () => expect(computeGroupStandings(t.teams, t.matches, t.manualOrder)).toMatchSnapshot());
  it("득점 순위·기록 커버리지", () => expect({ s: computeScorers(t.goals), c: goalCoverage(t.matches, t.goals) }).toMatchSnapshot());
  it("팀·선수 기록", () => {
    const teams = computeTeamRecords(t.teams, t.matches, t.cards);
    expect({ teams, leaders: teamLeaders(teams, t.matches), players: computePlayerRecords(t.goals, t.cards, t.matches) }).toMatchSnapshot();
  });
  it("8강 대진·토너먼트·시상", () => {
    const st = computeGroupStandings(t.teams, t.matches, t.manualOrder);
    expect({ qf: expectedQuarterFinals(st, t.matches), br: bracketByDivision(t.matches), podium: podium(t.matches) }).toMatchSnapshot();
  });
  it("팀별 최근 경기", () => expect(Object.fromEntries(t.teams.map((x) => [x.name, formOf(x.name, t.matches)]))).toMatchSnapshot());
});
