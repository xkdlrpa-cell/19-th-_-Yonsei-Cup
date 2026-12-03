import Link from "next/link";
import TestBanner from "../TestBanner";
import { loadTournamentPage, type SlugParams } from "./context";
import { podium, recentMatches, upcomingMatches } from "@/lib/summary";
import { computeScorers, goalCoverage } from "@/lib/scorers";
import MatchCard from "../MatchCard";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다

// 'YYYY-MM-DD' 글자에서 바로 읽는다 (서버 시간대와 무관하게 같은 날짜)
const fmt = (d: string) => {
  const [y, mo, da] = d.split("-").map(Number);
  return `${mo}/${da} (${"일월화수목금토"[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()]})`;
};

export default async function HomePage(props: SlugParams) {
  const { meta, t } = await loadTournamentPage(props);
  const scorersOf = (id: string) => {
    const c = new Map<string, number>();
    let own = 0;
    for (const g of t.goals.filter((g) => g.matchId === id)) {
      if (g.ownGoal) own += g.goals; // 자책골은 선수 이름 대신 개수만 (스코어와 득점자 수를 맞추려고)
      else c.set(g.player, (c.get(g.player) ?? 0) + g.goals);
    }
    return [...[...c].map(([p, n]) => (n > 1 ? `${p} ${n}` : p)), ...(own ? [`자책골 ${own}`] : [])];
  };
  const byDate = new Map<string, typeof t.matches>();
  for (const m of [...t.matches].sort((a, b) => (a.date + (a.time ?? "99")).localeCompare(b.date + (b.time ?? "99")))) {
    byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  }
  const podiums = podium(t.matches);
  const recent = recentMatches(t.matches);
  const upcoming = upcomingMatches(t.matches);
  const scorers = computeScorers(t.goals);
  const topScorers = scorers.filter((s) => s.rank === 1);
  const cov = goalCoverage(t.matches, t.goals);
  const played = t.matches.filter((m) => m.homeScore !== null).length;

  const finished = upcoming.length === 0 && played > 0;
  const dates = [...byDate.keys()];
  const period = dates.length ? `${fmt(dates[0])} – ${fmt(dates[dates.length - 1])}` : "";

  return (
    <>
      <TestBanner meta={meta} />
      <section className="hero">
        <div className="eyebrow">{[meta.branding.organizerLabel && `${meta.branding.organizerLabel} 주최`, meta.venue].filter(Boolean).join(" · ")}</div>
        <h1>{meta.name}</h1>
        <div className="hero-meta">
          <span>{period}</span>
          <span>{t.teams.length}개 팀</span>
          <span>{played}/{t.matches.length}경기 완료</span>
          <span className={`pill ${finished ? "done" : "live"}`}>{finished ? "대회 종료" : "진행 중"}</span>
        </div>
        <div className="podium">
          {podiums.map((p) => (
            <div className="champ" key={p.division}>
              <div className="champ-label">{p.division} 우승</div>
              <div className="champ-name">{p.champion ?? "진행 중"}</div>
              {p.final && p.champion && (
                <div className="champ-final">
                  결승 {p.final.home} <b>{p.final.homeScore}:{p.final.awayScore}</b>{p.final.homePk !== null && ` (PSO ${p.final.homePk}:${p.final.awayPk})`} {p.final.away}
                </div>
              )}
              {p.runnerUp && (
                <div className="champ-sub">
                  <span className="ru"><em>준우승</em>{p.runnerUp}</span>
                  {p.third && <span><em>3위</em>{p.third}</span>}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      <div className="dash">
        <section>
          <div className="sec-head"><h2>최근 경기</h2></div>
          {recent.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(m.id)} />)}
        </section>
        <section>
          <div className="sec-head"><h2>다음 경기</h2></div>
          {upcoming.length === 0 ? <div className="card empty">남은 경기가 없습니다. 대회가 끝났습니다.</div> : upcoming.map((m) => <MatchCard key={m.id} m={m} />)}
          <div className="sec-head"><h2>{cov.complete < cov.total ? "확인된 기록 기준 최다 득점" : "득점 1위"}</h2></div>
          <div className="card scorer">
            {topScorers.length === 0 ? <span className="muted">득점 기록 없음</span> : (
              <>
                <div className="scorer-row">
                  <div className="scorer-name">{topScorers.map((s) => s.player).join(", ")}<span>{[...new Set(topScorers.map((s) => s.team))].join(", ")}</span></div>
                  <div className="scorer-goals">{topScorers[0].goals}<small>골</small></div>
                </div>
                {cov.complete < cov.total && <div className="muted">득점 기록이 있는 {cov.complete}/{cov.total}경기만 집계했습니다. 공식 득점왕이 아닙니다.</div>}
              </>
            )}
          </div>
          <div className="quick">
            <Link href={`/${meta.slug}/standings`}>조별 순위<span>→</span></Link>
            <Link href={`/${meta.slug}/bracket`}>대진표<span>→</span></Link>
            <Link href={`/${meta.slug}/records`}>팀·선수 기록<span>→</span></Link>
          </div>
        </section>
      </div>

      <div className="sec-head" id="schedule"><h2>전체 일정·결과</h2></div>
      {[...byDate].map(([date, ms]) => (
        <section key={date} className="day">
          <h3 className="day-head">{fmt(date)}<span>{ms.length}경기</span></h3>
          <div className="grid">{ms.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(m.id)} />)}</div>
        </section>
      ))}
    </>
  );
}
