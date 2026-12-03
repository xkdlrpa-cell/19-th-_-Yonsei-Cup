import type { Match, Tournament } from "./types";

// 팀 페이지 주소: /<대회>/team/<팀 이름> (이름 그대로, 주소용으로만 인코딩)
export const teamHref = (slug: string, team: string) => `/${slug}/team/${encodeURIComponent(team)}`;

const key = (m: Match) => m.date + (m.time ?? "99:99") + m.id;

// 한 팀의 경기(날짜순)와 성적. 몰수·순위 제외 경기도 일정에는 보이고, 성적은 결과가 있는 경기 전부(공식 스코어 기준)로 센다.
export function teamOverview(t: Tournament, team: string) {
  const matches = t.matches.filter((m) => m.home === team || m.away === team).sort((a, b) => key(a).localeCompare(key(b)));
  const played = matches.filter((m) => m.homeScore !== null && !m.excluded);
  let won = 0, drawn = 0, lost = 0, gf = 0, ga = 0;
  for (const m of played) {
    const mine = m.home === team ? m.homeScore! : m.awayScore!;
    const theirs = m.home === team ? m.awayScore! : m.homeScore!;
    gf += mine; ga += theirs;
    const pk = m.homePk !== null && m.awayPk !== null ? (m.home === team ? m.homePk - m.awayPk : m.awayPk - m.homePk) : 0;
    if (mine > theirs || (mine === theirs && pk > 0)) won++;
    else if (mine < theirs || (mine === theirs && pk < 0)) lost++;
    else drawn++;
  }
  return {
    results: played.slice().reverse(), // 최근 경기가 위
    upcoming: matches.filter((m) => m.homeScore === null && !m.forfeit),
    excluded: matches.filter((m) => m.excluded),
    record: { played: played.length, won, drawn, lost, gf, ga },
  };
}
