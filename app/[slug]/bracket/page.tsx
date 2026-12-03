import TestBanner from "../../TestBanner";
import { loadTournamentPage, type SlugParams } from "../context";

export const dynamic = "force-dynamic"; // 비공개 대회는 로그인 쿠키로 권한을 확인하므로 요청마다 그린다. 공개 대회 DB 결과는 서버 보관본(lib/data.ts)에서 바로 가져온다
import { bracketByDivision, expectedQuarterFinals } from "@/lib/bracket";
import { computeGroupStandings, winnerOf } from "@/lib/standings";
import type { Match } from "@/lib/types";
import { redirect } from "next/navigation";

export default async function BracketPage(props: SlugParams) {
  const { meta, t } = await loadTournamentPage(props);
  if (meta.rules.format === "league") redirect(`/${meta.slug}/standings`); // 풀리그는 대진표가 없다
  const expected = expectedQuarterFinals(computeGroupStandings(t.teams, t.matches, t.manualOrder, meta.rules), t.matches);
  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head"><h1>대진표</h1>
      <p>8강은 A–B, C–D, E–F, G–H 조끼리. 8강 동점은 바로 승부차기, 4강 이상은 연장 후 승부차기.</p></div>
      {bracketByDivision(t.matches).map(({ division, rounds }) => (
        <section key={division}>
          <div className="sec-head"><h2>{division}</h2></div>
          <Flow rounds={rounds} />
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
                      <div className={w ? (w === m.home ? "win" : "lose") : ""}><span>{m.home}</span><span className="s">{m.homeScore ?? "-"}{m.homePk !== null && <small className="pk">PSO {m.homePk}</small>}</span></div>
                      <div className={w ? (w === m.away ? "win" : "lose") : ""}><span>{m.away}</span><span className="s">{m.awayScore ?? "-"}{m.awayPk !== null && <small className="pk">PSO {m.awayPk}</small>}</span></div>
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

type Round = { name: string; matches: Match[] };
// 부 제목 아래 한 줄 요약: 8강 → 4강 진출팀 → 결승 대진·스코어 → 우승
function Flow({ rounds }: { rounds: Round[] }) {
  const get = (n: string) => rounds.find((r) => r.name === n)?.matches ?? [];
  const winners = (ms: Match[]) => ms.map((m) => winnerOf(m)).filter((x): x is string => !!x);
  const sf = winners(get("8강"));
  const fin = get("결승")[0];
  const champ = fin ? winnerOf(fin) : null;
  if (get("8강").length === 0) return null;
  return (
    <ol className="flow">
      <li className="early"><em>8강</em>{get("8강").length * 2}팀</li>
      <li className="early"><em>4강</em>{sf.length ? sf.join(" · ") : "미정"}</li>
      <li><em>결승</em>{fin ? <>{fin.home} <b>{fin.homeScore ?? "-"}:{fin.awayScore ?? "-"}</b>{fin.homePk !== null && ` (PSO ${fin.homePk}:${fin.awayPk})`} {fin.away}</> : "미정"}</li>
      <li className="champ-step"><em>우승</em>{champ ?? "미정"}</li>
    </ol>
  );
}
