import { describe, expect, it } from "vitest";
import { checkInput, emptyGoal, lookupName, minuteKey, newPlayerCandidates, pkRequired, stateFromRecords, stepsFor, toPayload } from "./match-input";
import type { Match } from "./types";
import { parseRules, YONSEI_RULES } from "./tournament-rules";

const match = (o: Partial<Match> = {}): Match => ({
  id: "R1-1", date: "2026-03-22", time: null, stage: "1라운드", stageType: "league", round: 1, venue: null, division: null, group: null,
  home: "A", away: "B", homeScore: null, awayScore: null, homePk: null, awayPk: null, forfeit: false,
  originalHomeScore: null, originalAwayScore: null, excluded: false, excludedReason: null,
  homeYellow: 0, homeRed: 0, awayYellow: 0, awayRed: 0, zdp: null, source: null, note: null, updatedBy: null, updatedAt: null, ...o,
});
const goal = (team: string, name: string, number = "") => ({ ...emptyGoal(team), name, number });

describe("모바일 입력 계산", () => {
  it("단계: 기본 순서, 대회 설정 순서, 검토는 마지막", () => {
    expect(stepsFor(YONSEI_RULES)).toEqual(["score", "goals", "cards", "mom", "review"]);
    expect(stepsFor(parseRules({ input: { steps: ["goals", "score", "x", "goals"] } }))).toEqual(["goals", "score", "cards", "mom", "review"]);
  });

  it("기존 기록 → 입력 상태: 한 행 2골은 두 줄로 풀고 첫 줄만 행 번호 유지", () => {
    const m = match({ homeScore: 2, awayScore: 0, zdp: { team: "A", number: "9", name: "가" } });
    const s = stateFromRecords(m, [{ id: 5, matchId: "R1-1", team: "A", player: "가", goals: 2, shirtNumber: "9", minute: null, ownGoal: false, assist: null, assistNumber: null }], []);
    expect(s.goals.map((g) => g.id)).toEqual([5, null]);
    expect(s.mom).toEqual({ team: "A", number: "9", name: "가" });
  });

  it("기존 기록 → 입력 상태: 득점은 분 순서, 분 없는 줄은 뒤로", () => {
    const m = match({ homeScore: 3, awayScore: 0 });
    const row = (id: number, minute: string | null) => ({ id, matchId: "R1-1", team: "A", player: `p${id}`, goals: 1, shirtNumber: null, minute, ownGoal: false, assist: null, assistNumber: null });
    const s = stateFromRecords(m, [row(1, "25"), row(2, null), row(3, "43"), row(4, "33")], []);
    expect(s.goals.map((g) => g.id)).toEqual([1, 4, 3, 2]);
  });

  it("검사: 스코어 없음·득점 합 불일치는 오류", () => {
    const m = match();
    expect(checkInput(m, stateFromRecords(m, [], []), []).map((c) => c.level)).toContain("error");
    const s = { ...stateFromRecords(m, [], []), homeScore: 2, awayScore: 1, goals: [goal("A", "가"), goal("B", "나")] };
    expect(checkInput(m, s, []).find((c) => c.level === "error")?.text).toContain("득점 기록 합(1 : 1)");
    s.goals.push(goal("A", "다"));
    expect(checkInput(m, s, []).filter((c) => c.level === "error")).toEqual([]);
  });

  it("검사: 몰수는 득점 합을 보지 않고 3:0만 확인", () => {
    const m = match();
    const s = { ...stateFromRecords(m, [], []), forfeit: true, homeScore: 3, awayScore: 0 };
    expect(checkInput(m, s, []).filter((c) => c.level === "error")).toEqual([]);
    expect(checkInput(m, { ...s, homeScore: 2 }, []).some((c) => c.text.includes("3:0"))).toBe(true);
  });

  it("검사: 토너먼트 무승부는 승부차기 필수, 리그는 승부차기 불가", () => {
    const ko = match({ stageType: "knockout", stage: "8강" });
    const s = { ...stateFromRecords(ko, [], []), homeScore: 0, awayScore: 0 };
    expect(pkRequired(ko, s)).toBe(true);
    expect(checkInput(ko, s, []).some((c) => c.text.includes("승부차기 결과가 필요"))).toBe(true);
    expect(checkInput(ko, { ...s, homePk: 4, awayPk: 3 }, []).filter((c) => c.level === "error")).toEqual([]);
    const lg = match();
    expect(checkInput(lg, { ...s, homePk: 4, awayPk: 3 }, []).some((c) => c.text.includes("승부차기가 없습니다"))).toBe(true);
    expect(pkRequired(lg, s)).toBe(false);
  });

  it("검사: 경고 2장에 퇴장 없으면 경고만(오류 아님)", () => {
    const m = match();
    const s = { ...stateFromRecords(m, [], []), homeScore: 0, awayScore: 0,
      cards: [{ id: null, team: "A", number: "4", name: "가", card: "경고" as const, minute: "10" }, { id: null, team: "A", number: "4", name: "가", card: "경고" as const, minute: "50" }] };
    const r = checkInput(m, s, []);
    expect(r.filter((c) => c.level === "error")).toEqual([]);
    expect(r.some((c) => c.level === "warn" && c.text.includes("경고 2장"))).toBe(true);
  });

  it("검사: 명단에 없는 배번은 명단을 쓰는 팀만 안내 (자책골은 상대 팀 명단)", () => {
    const m = match();
    const roster = [{ team: "B", number: "5", name: "나", registered: true }];
    const s = { ...stateFromRecords(m, [], []), homeScore: 2, awayScore: 0, goals: [goal("A", "가", "9"), { ...goal("A", "다", "7"), ownGoal: true }] };
    const warns = checkInput(m, s, roster).filter((c) => c.level === "warn").map((c) => c.text);
    expect(warns).toEqual(["명단에 없는 배번: B 7번"]);
  });

  it("배번으로 이름 찾기: 하나일 때만", () => {
    const roster = [{ team: "A", number: "9", name: "가", registered: true }, { team: "A", number: "7", name: "나", registered: false }, { team: "A", number: "7", name: "다", registered: false }];
    expect(lookupName(roster, "A", "9")).toBe("가");
    expect(lookupName(roster, "A", "7")).toBeNull();
    expect(lookupName(roster, "B", "9")).toBeNull();
  });

  it("새 선수 후보: 명단에 없는 사람만, 미상 제외, 자책골은 상대 팀", () => {
    const m = match();
    const roster = [{ team: "A", number: "9", name: "가", registered: true }];
    const s = { ...stateFromRecords(m, [], []), goals: [goal("A", "가", "9"), goal("A", "미상"), { ...goal("A", "라", "3"), ownGoal: true }] };
    expect(newPlayerCandidates(m, s, roster)).toEqual([{ team: "B", number: "3", name: "라" }]);
  });

  it("확정 요청: 한 골 한 행, 자책골은 도움 없음, MOM 이름 없으면 비움", () => {
    const m = match();
    const s = { ...stateFromRecords(m, [], []), homeScore: 1, awayScore: 0, goals: [{ ...goal("A", "가", "9"), ownGoal: true, assistName: "x" }], mom: { team: "A", number: "", name: "" } };
    const p = toPayload(s, []);
    expect(p.goals[0]).toMatchObject({ goals: 1, own_goal: true, assist: null, shirt_number: "9" });
    expect(p.zdp_team).toBeNull();
  });

  it("분 정렬 키: 추가시간·시각 표기 포함", () => {
    expect(["45+2", "10", "", "45"].sort((a, b) => minuteKey(a) - minuteKey(b))).toEqual(["10", "45", "45+2", ""]);
    expect(["19:47", "19:03", "18:54"].sort((a, b) => minuteKey(a) - minuteKey(b))).toEqual(["18:54", "19:03", "19:47"]);
  });
});
