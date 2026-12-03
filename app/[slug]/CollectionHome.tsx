import Link from "next/link";
import { loadTournamentData } from "@/lib/access";
import { computeGroupStandings } from "@/lib/standings";
import { computeScorers } from "@/lib/scorers";
import { statsScope } from "@/lib/league";
import { brandingStyle } from "@/lib/branding";
import type { CollectionPage } from "@/lib/collections";
import type { TournamentMeta } from "@/lib/tournaments";
import TeamName from "../TeamName";

// 리그 하나의 요약 (우승·1~3위·득점 1위·경기 수)
async function summary(m: TournamentMeta, isPrivate: boolean) {
  const t = await loadTournamentData(m.id, isPrivate);
  const s = statsScope(t, m.rules);
  const rows = Object.values(computeGroupStandings(s.teams, s.matches, t.manualOrder, m.rules))[0] ?? [];
  const played = s.matches.filter((x) => x.homeScore !== null).length;
  const scorers = computeScorers(s.goals).filter((x) => x.rank === 1);
  return { rows, played, total: s.matches.length, teams: s.teams.length, scorers };
}

// 묶음 첫 화면: 리그(대회)마다 카드 하나, 카드 색 = 그 리그 색
export default async function CollectionHome({ page, privateIds = [] }: { page: CollectionPage; privateIds?: string[] }) {
  const { collection: c, members } = page;
  const sums = await Promise.all(members.map((m) => summary(m, privateIds.includes(m.id))));
  return (
    <>
      <section className="hero" style={Object.fromEntries(members.slice(0, 4).map((m, i) => [`--c${i + 1}`, m.branding.primary]))}>
        {c.branding.kicker && <div className="kicker">{c.branding.kicker}</div>}
        <h1>{c.name}</h1>
        {c.description && <p className="hero-desc">{c.description}</p>}
        <div className="hero-meta"><span>{members.length}개 리그</span><span>{sums.reduce((n, x) => n + x.teams, 0)}개 팀</span><span>{sums.reduce((n, x) => n + x.played, 0)}경기 기록</span></div>
      </section>

      <div className="sec-head"><h2>리그</h2></div>
      <div className="leagues">
        {members.map((m, i) => {
          const s = sums[i];
          const done = s.total > 0 && s.played === s.total;
          return (
            <Link key={m.id} href={`/${m.slug}`} className="league-card" style={brandingStyle(m.branding)}>
              <div className="lc-head">
                <span className="lc-en">{m.branding.kicker?.replace(/^\d{4}\s*/, "") ?? m.short ?? m.name}</span>
                <span className="lc-ko">{m.short ?? m.name}</span>
              </div>
              {s.rows.length === 0 ? (
                <div className="lc-body"><div className="lc-empty">결과 준비 중</div></div>
              ) : (
                <div className="lc-body">
                  <div className="lc-label">{done ? "우승" : "현재 1위"}</div>
                  <div className="lc-champ"><TeamName name={s.rows[0].team} /></div>
                  <div className="lc-pts">승점 {s.rows[0].points} · {s.rows[0].won}승 {s.rows[0].drawn}무 {s.rows[0].lost}패</div>
                  <ol className="lc-rest" start={2}>
                    {s.rows.slice(1, 3).map((r) => <li key={r.team}><b>{r.rank}</b>{r.team}<span>{r.points}</span></li>)}
                  </ol>
                  {s.scorers.length > 0 && <div className="lc-scorer">득점 1위 <b>{s.scorers.map((x) => x.player).join(", ")}</b> {s.scorers[0].goals}골</div>}
                </div>
              )}
              <div className="lc-foot"><span>{s.teams}팀 · {s.played}/{s.total}경기</span><span className="lc-go">리그 보기 →</span></div>
            </Link>
          );
        })}
      </div>
    </>
  );
}
