import Link from "next/link";
import { getTournament } from "@/lib/data";
import { podium, recentMatches, upcomingMatches } from "@/lib/summary";
import { computeScorers, goalCoverage } from "@/lib/scorers";
import MatchCard from "./MatchCard";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다

// 'YYYY-MM-DD' 글자에서 바로 읽는다 (서버 시간대와 무관하게 같은 날짜)
const fmt = (d: string) => {
  const [y, mo, da] = d.split("-").map(Number);
  return `${mo}/${da} (${"일월화수목금토"[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()]})`;
};

export default async function HomePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const scorersOf = (id: string) => {
    const c = new Map<string, number>();
    for (const g of t.goals.filter((g) => g.matchId === id && !g.ownGoal)) c.set(g.player, (c.get(g.player) ?? 0) + g.goals);
    return [...c].map(([p, n]) => (n > 1 ? `${p} ${n}` : p));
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

  return (
    <>
      {t.id !== (process.env.NEXT_PUBLIC_TOURNAMENT_ID ?? "19") && <div className="card note">점검용 대회 화면입니다 ({t.name}). 실제 대회 기록이 아닙니다.</div>}
      <section className="hero">
        <h1>{t.name}</h1>
        <p className="muted">{t.teams.length}팀 · {played}/{t.matches.length}경기 완료 · 연세대 신촌캠퍼스 대운동장</p>
        <div className="podium">
          {podiums.map((p) => (
            <div className="card champ" key={p.division}>
              <div className="muted">{p.division} 우승</div>
              <div className="champ-name">{p.champion ?? "진행 중"}</div>
              {p.final && p.champion && (
                <div className="muted">
                  결승 {p.final.home} {p.final.homeScore}:{p.final.awayScore}{p.final.homePk !== null && ` (PK ${p.final.homePk}:${p.final.awayPk})`} {p.final.away}
                </div>
              )}
              {p.runnerUp && <div className="muted">준우승 {p.runnerUp}{p.third && ` · 3위 ${p.third}`}</div>}
            </div>
          ))}
        </div>
      </section>

      <div className="dash">
        <section>
          <h2>최근 경기</h2>
          {recent.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(m.id)} />)}
        </section>
        <section>
          <h2>다음 경기</h2>
          {upcoming.length === 0 ? <div className="card muted">남은 경기가 없습니다. 대회가 끝났습니다.</div> : upcoming.map((m) => <MatchCard key={m.id} m={m} />)}
          <h2>{cov.complete < cov.total ? "확인된 기록 기준 최다 득점" : "득점 1위"}</h2>
          <div className="card">
            {topScorers.length === 0 ? <span className="muted">득점 기록 없음</span> : (
              <>
                <div className="champ-name" style={{ fontSize: 20 }}>{topScorers.map((s) => `${s.player} (${s.team})`).join(", ")}</div>
                <div className="muted">{topScorers[0].goals}골{cov.complete < cov.total && ` · 득점 기록이 있는 ${cov.complete}/${cov.total}경기만 집계. 공식 득점왕이 아닙니다`}</div>
              </>
            )}
          </div>
          <div className="quick">
            <Link href="/standings" className="card">조별 순위 →</Link>
            <Link href="/bracket" className="card">대진표 →</Link>
            <Link href="/scorers" className="card">득점 기록 →</Link>
          </div>
        </section>
      </div>

      <h2 id="schedule" style={{ marginTop: 32 }}>전체 일정·결과</h2>
      {[...byDate].map(([date, ms]) => (
        <section key={date}>
          <h3>{fmt(date)}</h3>
          <div className="grid">{ms.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(m.id)} />)}</div>
        </section>
      ))}
    </>
  );
}
