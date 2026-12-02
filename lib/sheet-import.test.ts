import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { loadTournamentFromCsv } from "./data";
import { planSheetImport } from "./sheet-import";

const t = loadTournamentFromCsv("19");
const goalsCsv = fs.readFileSync("data/19/goals.csv", "utf8");
const cardsCsv = fs.readFileSync("data/19/cards.csv", "utf8");
const empty = { goals: [], cards: [] };

describe("기록지 CSV 가져오기 계획", () => {
  it("19회 득점·카드 CSV 전체를 오류 없이 읽고, 기록지 있는 28경기 모두 스코어와 맞는다", () => {
    const p = planSheetImport(goalsCsv, cardsCsv, t.matches, empty);
    expect(p.errors).toEqual([]);
    expect(p.goalRows.length).toBe(118);
    expect(p.cardRows.length).toBe(24);
    expect(p.goalMatches.length).toBe(28);
    expect(p.matches.filter((m) => m.scoreMismatch)).toEqual([]);
  });

  it("도움 열은 선택: 있으면 이름·배번을 넘기고, 자책골 도움은 버린다", () => {
    const g = "경기번호,팀,선수,배번,자책골,도움,도움배번\nGS1-1,킥스,가,6,,나,8\nGS1-1,킥스,다,,Y,라,\nGS1-1,킥스,마,,,,\n";
    const p = planSheetImport(g, "", t.matches, empty);
    expect(p.errors).toEqual([]);
    expect(p.goalRows.map((r) => [r.player, r.assist, r.assist_number])).toEqual([["가", "나", "8"], ["다", "", ""], ["마", "", ""]]);
    expect(p.warnings.some((w) => w.includes("자책골에 도움"))).toBe(true);
    expect(planSheetImport(goalsCsv, "", t.matches, empty).goalRows.every((r) => r.assist === "")).toBe(true);
  });

  it("이미 들어 있는 기록은 바뀐다고 알려 준다 (지우고 다시 넣기)", () => {
    const p = planSheetImport(goalsCsv, "", t.matches, { goals: t.goals, cards: t.cards });
    expect(p.matches.find((m) => m.match.id === "GS1-7")!.replacedGoals).toBe(11);
    expect(p.warnings.some((w) => w.includes("CSV 내용으로 바뀝니다"))).toBe(true);
  });

  it("없는 경기·그 경기 팀이 아닌 팀·잘못된 카드는 반영을 막는다", () => {
    const g = "경기번호,팀,선수\nGS9-9,WTF,가\nGS1-1,WTF,나\n";
    const c = "경기번호,팀,선수,카드\nGS1-1,킥스,다,옐로\n";
    const p = planSheetImport(g, c, t.matches, empty);
    expect(p.errors).toHaveLength(3);
    expect(p.goalRows).toHaveLength(0);
  });

  it("득점자 합계가 스코어와 다르면 경고만 한다", () => {
    const p = planSheetImport("경기번호,팀,선수\nGS1-1,킥스,김민준\n", "", t.matches, empty);
    expect(p.errors).toEqual([]);
    expect(p.matches[0].scoreMismatch).toBe(true);
    expect(p.warnings[0]).toContain("0:1");
  });

  it("필수 열이 없으면 막는다", () => {
    expect(planSheetImport("경기번호,선수\nGS1-1,가\n", "", t.matches, empty).errors[0]).toContain("팀");
  });
});
