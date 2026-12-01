import { loadTournament } from "@/lib/data";
import { bracketByDivision } from "@/lib/bracket";
import { winnerOf } from "@/lib/standings";

export default function BracketPage() {
  const t = loadTournament();
  return (
    <>
      <h1>대진표</h1>
      <p className="muted">8강은 A–B, C–D, E–F, G–H 조끼리. 8강 동점은 바로 승부차기, 4강 이상은 연장 후 승부차기.</p>
      {bracketByDivision(t.matches).map(({ division, rounds }) => (
        <section key={division}>
          <h2>{division}</h2>
          <div className="rounds">
            {rounds.map((r) => (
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
