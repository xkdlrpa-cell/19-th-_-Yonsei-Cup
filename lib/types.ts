import type { Correction } from "./corrections";
// 연세배 단계 이름. 풀리그는 "1라운드"처럼 자유롭게 적고, 계산은 stageType·round를 본다.
export type Stage = "조별리그" | "8강" | "4강" | "3위결정전" | "결승" | (string & {});
// 계산용 경기 유형. group 조별 / knockout 토너먼트 / league 풀리그 / promotion 승강전·승강 PO
export type StageType = "group" | "knockout" | "league" | "promotion";
export type Division = "1위부" | "2위부" | null;

export interface Team {
  name: string;
  group: string; // 조. 조당 팀 수는 고정하지 않는다 (19회 H조는 2팀)
  affiliation: string | null; // 학과/단체
}

export interface Match {
  id: string; // 경기번호 (GS1-1, QF1-1, SF2-1, T1, F1 ...)
  date: string; // YYYY-MM-DD
  time: string | null;
  stage: Stage; // 화면에 보이는 단계 이름
  stageType: StageType;
  round: number | null; // 풀리그 라운드 번호. 조별·토너먼트는 null
  venue: string | null;
  division: Division;
  group: string | null;
  home: string;
  away: string;
  homeScore: number | null; // null = 아직 결과 없음
  awayScore: number | null;
  homePk: number | null;
  awayPk: number | null;
  forfeit: boolean; // 몰수. 공식 스코어(homeScore/awayScore)는 3:0
  originalHomeScore: number | null; // 몰수 전 실제 스코어 (있을 때만)
  originalAwayScore: number | null;
  excluded: boolean; // 순위 계산 제외 (실격 등 운영진 수동 판단)
  excludedReason: string | null;
  homeYellow: number; // 페어플레이용. 19회는 기록 없음 → 0
  homeRed: number;
  awayYellow: number;
  awayRed: number;
  zdp: { team: string; number: string; name: string } | null; // 경기별 ZDP
  source: string | null;
  note: string | null;
  updatedBy: string | null; // 마지막 수정자
  updatedAt: string | null;
}

export interface Goal {
  id?: number; // DB 행 번호 (Supabase에서만)
  matchId: string;
  team: string; // 골이 인정된 팀 (자책골이면 득을 본 팀)
  player: string;
  goals: number;
  shirtNumber: string | null;
  minute: string | null;
  ownGoal: boolean; // 스코어엔 포함, 득점 순위에선 제외
  assist: string | null; // 도움 선수 (기록지에 도움이 있는 대회만. 같은 팀 선수)
  assistNumber: string | null;
}

export interface Card {
  id?: number;
  matchId: string;
  team: string;
  player: string | null;
  shirtNumber: string | null;
  card: "경고" | "퇴장";
  minute: string | null;
}

export interface Tournament {
  id: string;
  name: string;
  teams: Team[];
  matches: Match[];
  goals: Goal[];
  cards: Card[];
  // 승자승·추첨처럼 자동으로 못 가리는 경우 운영진이 순위를 고정한다. { "G": ["연희그라운드", "발유", ...] }
  manualOrder: Record<string, string[]>;
  // 공개 정정 이력 (확정된 경기를 고친 것). 대회 설정에서 끄면 비어 있다
  corrections?: Correction[];
}
