export type Stage = "조별리그" | "8강" | "4강" | "3위결정전" | "결승";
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
  stage: Stage;
  division: Division;
  group: string | null;
  home: string;
  away: string;
  homeScore: number | null; // null = 아직 결과 없음
  awayScore: number | null;
  homePk: number | null;
  awayPk: number | null;
  forfeit: boolean;
  homeYellow: number; // 페어플레이용. 19회는 기록 없음 → 0
  homeRed: number;
  awayYellow: number;
  awayRed: number;
  zdp: { team: string; number: string; name: string } | null; // 경기별 수훈선수
  source: string | null;
  note: string | null;
}

export interface Goal {
  matchId: string;
  team: string;
  player: string;
  goals: number;
}

export interface Tournament {
  id: string;
  name: string;
  teams: Team[];
  matches: Match[];
  goals: Goal[];
  goalRecorded: Set<string>; // 득점 기록(기록지)이 있는 경기번호
  // 승자승·추첨처럼 자동으로 못 가리는 경우 운영진이 순위를 고정한다. { "G": ["연희그라운드", "발유", ...] }
  manualOrder: Record<string, string[]>;
}
