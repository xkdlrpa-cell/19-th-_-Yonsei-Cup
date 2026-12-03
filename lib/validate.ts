import type { Match } from "./types";

// 운영진 입력 검증. 저장을 막는 오류(errors)와 확인만 하면 되는 경고(warnings)를 나눈다.
export function validateMatch(m: Match, goalsByTeam?: { home: number; away: number }) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const isInt = (v: number | null) => v === null || (Number.isInteger(v) && v >= 0);

  if (![m.homeScore, m.awayScore, m.homePk, m.awayPk, m.originalHomeScore, m.originalAwayScore].every(isInt)) {
    errors.push("스코어는 0 이상의 정수여야 합니다.");
  }
  if ((m.homeScore === null) !== (m.awayScore === null)) errors.push("홈·원정 스코어는 둘 다 입력하거나 둘 다 비워야 합니다.");
  if ((m.homePk === null) !== (m.awayPk === null)) errors.push("승부차기 스코어는 둘 다 입력하거나 둘 다 비워야 합니다.");

  if (m.forfeit) {
    const ok = (m.homeScore === 3 && m.awayScore === 0) || (m.homeScore === 0 && m.awayScore === 3);
    if (!ok) errors.push("몰수 경기의 공식 스코어는 3:0 또는 0:3이어야 합니다.");
  }

  if (m.homePk !== null) {
    if (m.stageType === "group" || m.stageType === "league") errors.push(`${m.stageType === "group" ? "조별리그" : "리그 경기"}에는 승부차기가 없습니다.`);
    else if (m.homeScore !== m.awayScore) errors.push("승부차기는 정규·연장 스코어가 같을 때만 입력합니다.");
    else if (m.homePk === m.awayPk) errors.push("승부차기 스코어가 같으면 승자를 정할 수 없습니다.");
  } else if (m.stageType === "knockout" && m.homeScore !== null && m.homeScore === m.awayScore) {
    errors.push("토너먼트 경기가 무승부면 승부차기 스코어를 입력해야 합니다.");
  }

  if (m.excluded && !m.excludedReason?.trim()) errors.push("순위 제외 사유를 적어 주세요.");

  if (goalsByTeam && m.homeScore !== null && !m.forfeit) {
    const total = goalsByTeam.home + goalsByTeam.away;
    if (total > 0 && (goalsByTeam.home !== m.homeScore || goalsByTeam.away !== m.awayScore)) {
      warnings.push(`입력된 득점자 합계(${goalsByTeam.home}:${goalsByTeam.away})가 스코어(${m.homeScore}:${m.awayScore})와 다릅니다.`);
    }
  }
  return { errors, warnings };
}
