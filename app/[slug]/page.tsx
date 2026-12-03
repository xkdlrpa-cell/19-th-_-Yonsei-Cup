import Link from "next/link";
import TestBanner from "../TestBanner";
import { loadTournamentPage, type SlugParams } from "./context";
import { podium, recentMatches, upcomingMatches } from "@/lib/summary";
import { computeScorers, goalCoverage } from "@/lib/scorers";
import MatchCard from "../MatchCard";
import { computeGroupStandings } from "@/lib/standings";
import { pomLabel, statsScope } from "@/lib/league";
import { fmtDay, scorersOf } from "./ScheduleList";
import CollectionHome from "./CollectionHome";
import { getCollection } from "@/lib/collections";
import { getTournamentMeta } from "@/lib/tournaments";

export const revalidate = 60; // 미리 만들어 둔 화면을 바로 보여 준다. 운영진 저장 시 즉시, 그 밖엔 최대 60초마다 새로 만든다 (lib/cache-config.ts)

export default async function HomePage(props: SlugParams) {
  // 대회 묶음 주소면 묶음 첫 화면 (레이아웃이 묶음 머리·바닥을 씌운다)
  const slug = (await props.params).slug;
  if (!(await getTournamentMeta(slug))) {
    const col = await getCollection(slug);
    if (col) return <CollectionHome page={col} />;
  }
  const { meta, t } = await loadTournamentPage(props);
  const league = meta.rules.format === "league";
  const pom = pomLabel(meta.rules);
  const scoped = statsScope(t, meta.rules);
  const leagueRows = league ? Object.values(computeGroupStandings(scoped.teams, scoped.matches, t.manualOrder, meta.rules))[0] ?? [] : [];
  const leagueDone = league && scoped.matches.length > 0 && scoped.matches.every((m) => m.homeScore !== null);
  const podiums = podium(t.matches);
  const recent = recentMatches(t.matches);
  const upcoming = upcomingMatches(t.matches);
  const scorers = computeScorers(scoped.goals);
  const topScorers = scorers.filter((s) => s.rank === 1);
  const cov = goalCoverage(scoped.matches, scoped.goals);
  const played = t.matches.filter((m) => m.homeScore !== null).length;

  const finished = upcoming.length === 0 && played > 0;
  const dates = t.matches.map((m) => m.date).sort();
  const period = dates.length ? `${fmtDay(dates[0])} – ${fmtDay(dates[dates.length - 1])}` : "";

  return (
    <>
      <TestBanner meta={meta} />
      <section className="hero">
        <div className="eyebrow">{[meta.branding.organizerLabel && `${meta.branding.organizerLabel} 주최`, meta.venue].filter(Boolean).join(" · ")}</div>
        {meta.branding.kicker && <div className="kicker">{meta.branding.kicker}</div>}
        <h1>{meta.name}</h1>
        <div className="hero-meta">
          <span>{period}</span>
          <span>{(league ? scoped.teams : t.teams).length}개 팀</span>
          <span>{played}/{t.matches.length}경기 완료</span>
          <span className={`pill ${finished ? "done" : "live"}`}>{finished ? "대회 종료" : "진행 중"}</span>
        </div>
        {league ? (
          <div className="podium">
            <div className="champ">
              <div className="champ-label">{leagueDone ? "리그 우승" : "현재 1위"}</div>
              <div className="champ-name">{leagueRows[0]?.team ?? "진행 중"}</div>
              {leagueRows[0] && <div className="champ-final">승점 {leagueRows[0].points} · {leagueRows[0].won}승 {leagueRows[0].drawn}무 {leagueRows[0].lost}패</div>}
              {leagueRows.length > 2 && (
                <div className="champ-sub">
                  <span className="ru"><em>2위</em>{leagueRows[1].team}</span>
                  <span><em>3위</em>{leagueRows[2].team}</span>
                </div>
              )}
            </div>
          </div>
        ) : (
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
        )}
      </section>

      <div className="dash">
        <section>
          <div className="sec-head"><h2>최근 경기</h2></div>
          {recent.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(t, m.id)} pom={pom} />)}
        </section>
        <section>
          <div className="sec-head"><h2>다음 경기</h2></div>
          {upcoming.length === 0 ? <div className="card empty">남은 경기가 없습니다. 대회가 끝났습니다.</div> : upcoming.map((m) => <MatchCard key={m.id} m={m} pom={pom} />)}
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
            <Link href={`/${meta.slug}/schedule`}>{league ? "라운드별 결과" : "전체 일정·결과"}<span>→</span></Link>
            <Link href={`/${meta.slug}/standings`}>{league ? "리그 순위" : "조별 순위"}<span>→</span></Link>
            {!league && <Link href={`/${meta.slug}/bracket`}>대진표<span>→</span></Link>}
            <Link href={`/${meta.slug}/records`}>팀·선수 기록<span>→</span></Link>
          </div>
        </section>
      </div>
    </>
  );
}
