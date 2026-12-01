import { getTournament } from "@/lib/data";
import TestBanner from "../TestBanner";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다
import { computeGroupStandings } from "@/lib/standings";
import { formOf } from "@/lib/summary";

export default async function StandingsPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const groups = computeGroupStandings(t.teams, t.matches, t.manualOrder);
  return (
    <>
      <TestBanner id={t.id} name={t.name} />
      <div className="page-head"><span className="eyebrow">Group Stage</span><h1>조별 순위</h1>
      <p>경기 결과에서 자동 계산. 순위 기준: 승점(승3·무1) → 골득실 → 다득점 → 페어플레이(경고 −1, 퇴장 −3) → 승자승·추첨(운영진 지정). 조 1위는 1위부, 2위는 2위부 8강.</p></div>
      <div className="legend">
        <span><i style={{ background: "var(--accent)" }} />1위 → 1위부 8강</span>
        <span><i style={{ background: "var(--q2)" }} />2위 → 2위부 8강</span>
        <span><i style={{ border: "1px solid var(--line)" }} />3위 탈락</span>
        <span><span className="form"><span className="W">승</span><span className="D">무</span><span className="L">패</span></span> 조별 경기 결과(왼쪽부터 순서대로)</span>
      </div>
      <div className="grid wide">
        {Object.entries(groups).map(([g, rows]) => (
          <div className="card group" key={g}>
            <div className="group-head"><span>GROUP</span>{g}조</div>
            <table>
              <thead><tr><th>#</th><th style={{ textAlign: "left" }}>팀</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득점</th><th>실점</th><th>득실</th><th className="pts">승점</th><th>결과</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team} data-team={r.team} data-rank={r.rank} data-points={r.points} className={r.rank === 1 ? "q1" : r.rank === 2 ? "q2" : "out"}>
                    <td className="rk">{r.rank}</td>
                    <td className="team">{r.team}{r.tiedWith.length > 0 && <span className="note"> (동률·운영진 지정 필요)</span>}</td>
                    <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td>
                    <td>{r.gf}</td><td>{r.ga}</td>
                    <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td className="pts">{r.points}</td>
                    <td><span className="form">{formOf(r.team, t.matches).map((f) => (
                      <span key={f.id} className={f.result} title={`${f.id} ${f.label}`}>{f.result === "W" ? "승" : f.result === "D" ? "무" : "패"}</span>
                    ))}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {t.matches.some((m) => m.group === g && m.homeScore === null) && <div className="note">결과 미입력 경기 있음</div>}
          </div>
        ))}
      </div>
    </>
  );
}
