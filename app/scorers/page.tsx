import { loadTournament } from "@/lib/data";
import { computeScorers } from "@/lib/scorers";

export default function ScorersPage() {
  const t = loadTournament();
  const rows = computeScorers(t.goals);
  return (
    <>
      <h1>득점 순위</h1>
      <p className="muted">조별리그 득점 포함. 득점왕 시상: ZD 상품권 5만 원.</p>
      {rows.length === 0 ? (
        <div className="card">제19회 득점자 기록이 아직 없습니다. 운영진이 경기별 득점자를 입력하면 여기에 자동으로 집계됩니다.</div>
      ) : (
        <div className="card">
          <table>
            <thead><tr><th>#</th><th style={{ textAlign: "left" }}>선수</th><th style={{ textAlign: "left" }}>팀</th><th>골</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.team + r.player}><td>{r.rank}</td><td className="team">{r.player}</td><td className="team">{r.team}</td><td><b>{r.goals}</b></td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
