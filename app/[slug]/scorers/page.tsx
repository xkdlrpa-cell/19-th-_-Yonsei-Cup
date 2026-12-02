import { getTournament } from "@/lib/data";
import TestBanner from "../TestBanner";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다
import { computeScorers, goalCoverage } from "@/lib/scorers";

export default async function ScorersPage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const rows = computeScorers(t.goals);
  const cov = goalCoverage(t.matches, t.goals);
  const partial = cov.complete < cov.total;
  return (
    <>
      <TestBanner id={t.id} name={t.name} />
      <div className="page-head"><h1>{partial ? "득점 기록 (부분 집계)" : "득점 순위"}</h1></div>
      {partial && (
        <div className="card coverage">
          <div className="cov-title"><b>{cov.complete}/{cov.total}경기 집계</b> · 공식 득점왕 미확정</div>
          <div className="muted">득점자 기록이 있는 경기만 셌습니다. 나머지 {cov.total - cov.complete}경기는 개인 득점 기록이 없어 아래 순위는 대회 전체 순위가 아닙니다.</div>
        </div>
      )}
      <p className="muted">자책골 제외. 몰수 경기는 집계 대상이 아닙니다. 득점왕 시상: ZD 상품권 5만 원(조별리그 득점 포함).</p>
      {rows.length === 0 ? (
        <div className="card">득점자 기록이 아직 없습니다. 운영진이 경기별 득점자를 입력하면 여기에 자동으로 집계됩니다.</div>
      ) : (
        <div className="card group">
          <table>
            <thead><tr><th>#</th><th style={{ textAlign: "left" }}>선수</th><th style={{ textAlign: "left" }}>팀</th><th>골</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.team + r.player}><td className="rk">{r.rank}</td><td className="team"><b>{r.player}</b></td><td className="team muted-cell">{r.team}</td><td className="pts">{r.goals}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      {partial && <p className="muted">득점 기록 없는 경기 ({cov.missing.length}): {cov.missing.join(", ")}</p>}
    </>
  );
}
