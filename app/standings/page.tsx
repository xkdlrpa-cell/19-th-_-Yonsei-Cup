import { getTournament } from "@/lib/data";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다
import { computeGroupStandings } from "@/lib/standings";

export default async function StandingsPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const groups = computeGroupStandings(t.teams, t.matches, t.manualOrder);
  return (
    <>
      <h1>조별 순위</h1>
      <p className="muted">경기 결과에서 자동 계산. 순위 기준: 승점(승3·무1) → 골득실 → 다득점 → 페어플레이(경고 −1, 퇴장 −3) → 승자승·추첨(운영진 지정). 조 1위는 1위부, 2위는 2위부 8강.</p>
      <div className="grid">
        {Object.entries(groups).map(([g, rows]) => (
          <div className="card" key={g}>
            <h2 style={{ marginTop: 0 }}>{g}조</h2>
            <table>
              <thead><tr><th>#</th><th style={{ textAlign: "left" }}>팀</th><th>경기</th><th>승</th><th>무</th><th>패</th><th>득실</th><th>승점</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team} data-team={r.team} data-rank={r.rank} data-points={r.points} className={r.rank === 1 ? "q1" : r.rank === 2 ? "q2" : ""}>
                    <td>{r.rank}</td>
                    <td className="team">{r.team}{r.tiedWith.length > 0 && <span className="note"> (동률·운영진 지정 필요)</span>}</td>
                    <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td>
                    <td title={`${r.gf}득 ${r.ga}실`}>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td><b>{r.points}</b></td>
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
