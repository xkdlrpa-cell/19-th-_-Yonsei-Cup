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
      <div className="page-head"><span className="eyebrow">Goals</span><h1>{partial ? "득점 기록 (부분 집계)" : "득점 순위"}</h1></div>
      {partial && (
        <div className="card coverage">
          <div className="big">{cov.complete}<span>/{cov.total}경기</span></div>
          <div>
            <b>득점자 기록이 확보된 경기만 집계했습니다.</b> 나머지 {cov.total - cov.complete}경기는 개인 득점 기록이 없어,
            아래 순위는 대회 전체 득점 순위(득점왕)가 아닙니다. 누락은 팀·선수마다 고르지 않습니다.
            <div className="muted" style={{ marginTop: 6 }}>기록 없는 경기: {cov.missing.join(", ")}</div>
          </div>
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
    </>
  );
}
