import { getTournament } from "@/lib/data";
import TestBanner from "../TestBanner";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다
import { bracketByDivision, expectedQuarterFinals } from "@/lib/bracket";
import { computeGroupStandings, winnerOf } from "@/lib/standings";

export default async function BracketPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const expected = expectedQuarterFinals(computeGroupStandings(t.teams, t.matches, t.manualOrder), t.matches);
  return (
    <>
      <TestBanner id={t.id} name={t.name} />
      <div className="page-head"><span className="eyebrow">Knockout Stage</span><h1>대진표</h1>
      <p>8강은 A–B, C–D, E–F, G–H 조끼리. 8강 동점은 바로 승부차기, 4강 이상은 연장 후 승부차기.</p></div>
      {bracketByDivision(t.matches).map(({ division, rounds }) => (
        <section key={division}>
          <div className="sec-head"><span className="eyebrow">{division === "1위부" ? "Division 1" : "Division 2"}</span><h2>{division}</h2></div>
          <div className="rounds">
            {rounds[0].matches.length === 0 && (
              <div>
                <div className="round-name">8강 (조별 순위 기준 예상)</div>
                {expected.find((e) => e.division === division)!.games.map((g) => (
                  <div className="card bm" key={g.id}>
                    {g.slots.map((s, i) => (
                      <div key={i}>{s.locked ? <span className="locked">미정 · {s.reason}</span> : <span>{s.team}</span>}</div>
                    ))}
                    <div className="bm-meta">{g.id}</div>
                  </div>
                ))}
              </div>
            )}
            {rounds.filter((r) => r.matches.length > 0 || r.name !== "8강").map((r) => (
              <div key={r.name}>
                <div className="round-name">{r.name}</div>
                {r.matches.map((m) => {
                  const w = winnerOf(m);
                  return (
                    <div className={`card bm ${r.name === "결승" ? "final" : ""}`} key={m.id}>
                      <div className={w ? (w === m.home ? "win" : "lose") : ""}><span>{m.home}</span><span className="s">{m.homeScore ?? "-"}{m.homePk !== null && <small> ({m.homePk})</small>}</span></div>
                      <div className={w ? (w === m.away ? "win" : "lose") : ""}><span>{m.away}</span><span className="s">{m.awayScore ?? "-"}{m.awayPk !== null && <small> ({m.awayPk})</small>}</span></div>
                      <div className="bm-meta">{m.id} · {Number(m.date.slice(5, 7))}/{Number(m.date.slice(8))} {m.time}</div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
