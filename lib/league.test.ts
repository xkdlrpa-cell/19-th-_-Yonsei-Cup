// 풀리그 순위 계산 검증.
// 1) 실제 8팀 단일 풀리그 한 시즌(28경기)의 결과로 계산한 순위가 공식 최종 순위표와 같은지.
//    공개 저장소라 팀 이름은 기호로 바꿨다(팀A~팀H). 원본 대응표는 저장소 밖에 있다.
// 2) 최종 순위 일치만으로는 못 잡는 동률 처리를 가상 사례로 따로 검증한다(2팀·3팀 동률, 일부만 갈림, 완전 동률, 몰수·제외, 승강전 제외).
import { describe, expect, it } from "vitest";
import { computeGroupStandings } from "./standings";
import { parseRules, describeTiebreakers, type TournamentRules } from "./tournament-rules";
import type { Match, Team, Tournament } from "./types";
import { statsScope } from "./league";

// 리그 규칙(공식 순위표 캡션): 승점 → 득실차 → 다득점 → 승자승 → 다승 → 페어플레이 → 추첨.
// 승자승 세부 방식이 확인되지 않아 다득점까지만 자동, 그 뒤는 운영진 지정.
const LEAGUE: TournamentRules = parseRules({
  format: "league",
  points: { win: 3, draw: 1, loss: 0 },
  tiebreakers: ["points", "goal_diff", "goals_for", "head_to_head", "manual"],
  fairPlay: null,
  manualLabel: "승자승·다승·페어플레이·추첨(운영진 지정)",
});

let seq = 0;
function lm(round: number, home: string, hs: number | null, as: number | null, away: string, extra: Partial<Match> = {}): Match {
  return {
    id: `L${round}-${++seq}`, date: "2026-03-22", time: null, stage: `${round}라운드`, stageType: "league", round, venue: null,
    division: null, group: null, home, away, homeScore: hs, awayScore: as, homePk: null, awayPk: null,
    forfeit: false, originalHomeScore: null, originalAwayScore: null, excluded: false, excludedReason: null,
    homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0, zdp: null, source: null, note: null, updatedBy: null, updatedAt: null, ...extra,
  };
}
const teamsOf = (names: string[]): Team[] => names.map((name) => ({ name, group: "S", affiliation: null }));
const table = (teams: Team[], ms: Match[], manual: Record<string, string[]> = {}) => computeGroupStandings(teams, ms, manual, LEAGUE).S;
const order = (rows: { team: string }[]) => rows.map((r) => r.team);

// 2026 시즌 실제 결과 (라운드, 홈, 홈득점, 원정득점, 원정)
const SEASON: [number, string, number, number, string][] = [
  [1, "팀A", 2, 1, "팀B"],
  [1, "팀C", 1, 1, "팀D"],
  [1, "팀E", 0, 1, "팀F"],
  [1, "팀G", 4, 0, "팀H"],
  [2, "팀B", 3, 0, "팀E"],
  [2, "팀H", 3, 0, "팀C"],
  [2, "팀D", 1, 4, "팀G"],
  [2, "팀F", 1, 2, "팀A"],
  [3, "팀C", 3, 5, "팀G"],
  [3, "팀H", 2, 0, "팀D"],
  [3, "팀A", 2, 0, "팀E"],
  [3, "팀F", 1, 2, "팀B"],
  [4, "팀E", 0, 4, "팀G"],
  [4, "팀C", 0, 1, "팀A"],
  [4, "팀B", 1, 0, "팀D"],
  [4, "팀F", 1, 0, "팀H"],
  [5, "팀A", 0, 0, "팀D"],
  [5, "팀C", 2, 1, "팀B"],
  [5, "팀G", 3, 0, "팀F"],
  [5, "팀E", 3, 2, "팀H"],
  [6, "팀B", 1, 2, "팀G"],
  [6, "팀F", 3, 0, "팀C"],
  [6, "팀D", 4, 1, "팀E"],
  [6, "팀H", 1, 1, "팀A"],
  [7, "팀F", 2, 1, "팀D"],
  [7, "팀C", 1, 1, "팀E"],
  [7, "팀A", 3, 2, "팀G"],
  [7, "팀H", 0, 2, "팀B"],
];

describe("실제 시즌 재현 (8팀 단일 풀리그)", () => {
  const teams = teamsOf(["팀A", "팀B", "팀C", "팀D", "팀E", "팀F", "팀G", "팀H", "외부팀"]);
  const ms = SEASON.map(([r, h, hs, as, a]) => lm(r, h, hs, as, a));
  // 시즌 끝 승강 플레이오프: 리그 7위(팀C)와 다른 리그 팀. 리그 순위에 들어가면 안 된다.
  ms.push(lm(8, "팀C", 2, 3, "외부팀", { stage: "승강 플레이오프", stageType: "promotion", round: null }));
  const rows = table(teams, ms);

  it("28경기, 팀마다 7경기", () => {
    expect(ms.filter((m) => m.stageType === "league")).toHaveLength(28);
    expect(rows.every((r) => r.played === 7)).toBe(true);
  });
  it("공식 최종 순위표와 순위·승점·승무패·득실이 같다", () => {
    expect(rows.map((r) => [r.team, r.points, r.won, r.drawn, r.lost, r.gf, r.ga])).toEqual([
      ["팀G", 18, 6, 0, 1, 24, 8],
      ["팀A", 17, 5, 2, 0, 11, 5],
      ["팀B", 12, 4, 0, 3, 11, 7],
      ["팀F", 12, 4, 0, 3, 9, 8],
      ["팀H", 7, 2, 1, 4, 8, 11],
      ["팀D", 5, 1, 2, 4, 7, 11],
      ["팀C", 5, 1, 2, 4, 7, 15],
      ["팀E", 4, 1, 1, 5, 5, 17],
    ]);
  });
  it("승강 플레이오프와 다른 리그 팀은 순위표에 없다", () => {
    expect(order(rows)).not.toContain("외부팀");
    expect(rows.find((r) => r.team === "팀C")!.played).toBe(7);
  });
  it("동률 팀은 모두 득실차에서 갈려 운영진 지정이 필요 없다", () => {
    expect(rows.every((r) => r.tiedWith.length === 0)).toBe(true);
  });
});

describe("동률 처리 (가상 사례)", () => {
  it("2팀 승점 동률 → 득실차", () => {
    const rows = table(teamsOf(["P", "Q", "R"]), [lm(1, "P", 3, 0, "R"), lm(2, "Q", 1, 0, "R"), lm(3, "P", 0, 0, "Q")]);
    expect(order(rows)).toEqual(["P", "Q", "R"]);
  });
  it("승점·득실 같음 → 다득점", () => {
    const rows = table(teamsOf(["P", "Q", "R"]), [lm(1, "P", 3, 2, "R"), lm(2, "Q", 1, 0, "R"), lm(3, "P", 1, 1, "Q")]);
    expect(order(rows)).toEqual(["P", "Q", "R"]);
    expect(rows[0].tiedWith).toEqual([]);
  });
  it("다득점까지 같으면 자동으로 안 가리고 운영진 지정 대상으로 표시", () => {
    const rows = table(teamsOf(["P", "Q", "R"]), [lm(1, "P", 1, 0, "R"), lm(2, "Q", 1, 0, "R"), lm(3, "P", 1, 1, "Q")]);
    expect(rows.find((r) => r.team === "P")!.tiedWith).toEqual(["Q"]);
    expect(rows.find((r) => r.team === "R")!.tiedWith).toEqual([]);
  });
  it("완전 동률은 운영진이 고정한 순서를 따른다", () => {
    const ms = [lm(1, "P", 1, 0, "R"), lm(2, "Q", 1, 0, "R"), lm(3, "P", 1, 1, "Q")];
    const rows = table(teamsOf(["P", "Q", "R"]), ms, { S: ["Q", "P"] });
    expect(order(rows)).toEqual(["Q", "P", "R"]);
    expect(rows[0].tiedWith).toEqual([]);
  });
  it("3팀 동률 중 일부만 득실차로 갈리면, 남은 둘만 운영진 지정", () => {
    // P·Q·R 모두 승점 6. P는 득실 +2, Q·R은 +1·2득점으로 같다.
    const ms = [lm(1, "P", 1, 0, "Q"), lm(1, "R", 1, 0, "S"), lm(2, "P", 0, 1, "R"), lm(2, "Q", 1, 0, "S"), lm(3, "P", 2, 0, "S"), lm(3, "Q", 1, 0, "R")];
    const rows = table(teamsOf(["P", "Q", "R", "S"]), ms);
    expect(rows[0].team).toBe("P");
    expect(rows[0].tiedWith).toEqual([]);
    expect(rows.find((r) => r.team === "Q")!.tiedWith).toEqual(["R"]);
  });
  it("결과 미입력·순위 제외 경기는 계산에서 빠지고, 몰수는 공식 스코어로 센다", () => {
    const ms = [lm(1, "P", null, null, "Q"), lm(2, "P", 5, 0, "R", { excluded: true }), lm(3, "Q", 3, 0, "R", { forfeit: true })];
    const rows = table(teamsOf(["P", "Q", "R"]), ms);
    expect(order(rows)).toEqual(["Q", "P", "R"]);
    expect(rows.find((r) => r.team === "P")!.played).toBe(0);
  });
  it("중도 이탈 팀: 그 팀 경기를 모두 제외하면 순위표·기록에서 빠지고, 일정에는 남는다", () => {
    const ms = [lm(1, "X", 2, 0, "P"), lm(2, "Q", 3, 0, "X", { forfeit: true }), lm(1, "P", 1, 1, "Q")].map((m) => (m.home === "X" || m.away === "X" ? { ...m, excluded: true } : m));
    const teams = teamsOf(["P", "Q", "X"]);
    expect(order(table(teams, ms))).toEqual(["P", "Q"]);
    const t = { teams, matches: ms, goals: [{ matchId: ms[0].id, team: "X", player: "갑", goals: 2, number: null, minute: null, ownGoal: false, needsCheck: false, note: null }], cards: [], manualOrder: {} } as unknown as Tournament;
    const s = statsScope(t, LEAGUE);
    expect(s.teams.map((x) => x.name)).toEqual(["P", "Q"]);
    expect(s.goals).toHaveLength(0);
    expect(t.matches).toHaveLength(3);
  });
  it("순위표 설명 문장", () => {
    expect(describeTiebreakers(LEAGUE)).toBe("승점(승3·무1) → 골득실 → 다득점 → 승자승 → 승자승·다승·페어플레이·추첨(운영진 지정)");
  });
  it("시즌 결과: 모르는 종류·팀 없는 줄은 버림", () => {
    const r = parseRules({ format: "league", outcome: { items: [{ kind: "promote", team: "팀A", text: "1위" }, { kind: "x", team: "팀B" }, { kind: "relegate" }] } });
    expect(r.outcome).toEqual({ title: "시즌 결과", items: [{ kind: "promote", team: "팀A", text: "1위" }] });
    expect(parseRules({}).outcome).toBeUndefined();
  });
});
