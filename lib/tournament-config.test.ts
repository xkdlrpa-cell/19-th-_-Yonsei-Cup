// 대회별 설정(규칙·브랜딩·대회 정보) 읽기 테스트
import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { describeTiebreakers, parseRules, YONSEI_RULES } from "./tournament-rules";
import { contrastRatio, parseBranding } from "./branding";
import { metaFromRow } from "./tournaments";

const json19 = JSON.parse(fs.readFileSync("data/19/tournament.json", "utf8"));

describe("대회 규칙 설정", () => {
  it("19회 설정 파일 = 연세배형 기본값 (지금까지 코드에 박혀 있던 규칙과 같다)", () => {
    const { recordNotes, ...rules } = parseRules(json19.rules); // 안내 문구는 계산 규칙이 아니다
    expect(rules).toEqual(YONSEI_RULES);
    expect(recordNotes?.goals).toContain("득점왕");
  });
  it("비어 있거나 일부만 있으면 빠진 칸을 기본값으로 채운다", () => {
    expect(parseRules(null)).toEqual(YONSEI_RULES);
    const r = parseRules({ points: { win: 2 }, tiebreakers: ["points", "head_to_head", "이상한값"], fairPlay: null });
    expect(r.points).toEqual({ win: 2, draw: 1, loss: 0 });
    expect(r.tiebreakers).toEqual(["points", "head_to_head"]);
    expect(r.fairPlay).toBeNull();
  });
  it("순위 기준 설명 문장: 19회 화면 문구와 같다", () => {
    expect(describeTiebreakers(YONSEI_RULES)).toBe("승점(승3·무1) → 골득실 → 다득점 → 페어플레이(경고 −1, 퇴장 −3) → 승자승·추첨(운영진 지정)");
  });
  it("순위표 위 한 줄 요약: 괄호·운영진 지정 단계 없이", () => {
    expect(describeTiebreakers(YONSEI_RULES, { short: true })).toBe("승점 → 골득실 → 다득점 → 페어플레이");
  });
  it("페어플레이를 안 쓰는 대회는 설명에서도 빠진다", () => {
    expect(describeTiebreakers(parseRules({ tiebreakers: ["points", "head_to_head", "goal_diff"], fairPlay: null }))).toBe("승점(승3·무1) → 승자승 → 골득실");
  });
});

describe("대회 브랜딩", () => {
  it("흰 글씨가 안 읽히는 밝은 주색은 받지 않는다", () => {
    expect(contrastRatio("#0b1d3f", "#ffffff")).toBeGreaterThan(4.5);
    expect(parseBranding({ primary: "#ffe600" }, null).primary).toBe("#1e293b");
    expect(parseBranding({ primary: "#0b1d3f" }, null).primary).toBe("#0b1d3f");
  });
  it("주최 표기가 없으면 주최 단체명으로 채운다", () => {
    const b = parseBranding({}, "총학생회 체육국");
    expect(b.organizerLabel).toBe("총학생회 체육국");
    expect(b.footerNote).toBe("주최 총학생회 체육국");
    expect(b.logo).toBeNull();
  });
});

describe("대회 정보", () => {
  it("19회: 주소 이름 yonsei-19, FC연세 로고·남색", () => {
    const m = metaFromRow(json19);
    expect(m.slug).toBe("yonsei-19");
    expect(m.id).toBe("19");
    expect(m.branding.logo).toBe("/fc-yonsei-mark-white.png");
    expect(m.branding.primary).toBe("#0b1d3f");
    expect(m.status).toBe("종료");
  });
  it("DB 행(snake_case)도 같은 모양으로 읽는다", () => {
    const m = metaFromRow({ id: "x", slug: "x-cup", name: "X배", start_date: "2027-05-01", status: "진행", rules: {}, branding: {} });
    expect(m.startDate).toBe("2027-05-01");
    expect(m.rules).toEqual(YONSEI_RULES);
    expect(m.listed).toBe(true);
  });
});
