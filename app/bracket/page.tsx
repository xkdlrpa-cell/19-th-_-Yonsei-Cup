import { getTournament } from "@/lib/data";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다
import { bracketByDivision, expectedQuarterFinals } from "@/lib/bracket";
import { computeGroupStandings, winnerOf } from "@/lib/standings";

export default async function BracketPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const expected = expectedQuarterFinals(computeGroupStandings(t.teams, t.matches, t.manualOrder), t.matches);
  return (
    <>
      {t.id !== (process.env.NEXT_PUBLIC_TOURNAMENT_ID ?? "19") && <div className="card note">점검용 대회 화면입니다 ({t.name}). 실제 대회 기록이 아닙니다.</div>}
      <h1>대진표</h1>
      <p className="muted">8강은 A–B, C–D, E–F, G–H 조끼리. 8강 동점은 바로 승부차기, 4강 이상은 연장 후 승부차기.</p>
      {bracketByDivision(t.matches).map(({ division, rounds }) => (
        <section key={division}>
          <h2>{division}</h2>
          <div className="rounds">
            {rounds[0].matches.length === 0 && (
              <div>
                <div className="muted" style={{ marginBottom: 6 }}>8강 (조별 순위 기준 예상)</div>
                {expected.find((e) => e.division === division)!.games.map((g) => (
                  <div className="card bm" key={g.id}>
                    {g.slots.map((s, i) => (
                      <div key={i}>{s.locked ? <span className="locked">미정 · {s.reason}</span> : <span>{s.team}</span>}</div>
                    ))}
                    <div className="muted">{g.id}</div>
                  </div>
                ))}
              </div>
            )}
            {rounds.filter((r) => r.matches.length > 0 || r.name !== "8강").map((r) => (
              <div key={r.name}>
                <div className="muted" style={{ marginBottom: 6 }}>{r.name}</div>
                {r.matches.map((m) => {
                  const w = winnerOf(m);
                  return (
                    <div className="card bm" key={m.id}>
                      <div className={w === m.home ? "win" : ""}><span>{m.home}</span><span>{m.homeScore ?? "-"}{m.homePk !== null && ` (${m.homePk})`}</span></div>
                      <div className={w === m.away ? "win" : ""}><span>{m.away}</span><span>{m.awayScore ?? "-"}{m.awayPk !== null && ` (${m.awayPk})`}</span></div>
                      <div className="muted">{m.id} · {m.date.slice(5).replace("-", "/")} {m.time}</div>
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
