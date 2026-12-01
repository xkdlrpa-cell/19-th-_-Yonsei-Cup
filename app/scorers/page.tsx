import { loadTournament } from "@/lib/data";
import { computeScorers } from "@/lib/scorers";

export default function ScorersPage() {
  const t = loadTournament();
  const rows = computeScorers(t.goals);
  return (
    <>
      <h1>득점 순위</h1>
      <p className="muted">조별리그 득점 포함, 자책골 제외. 득점왕 시상: ZD 상품권 5만 원.</p>
      {t.goalRecorded.size < t.matches.length && (
        <div className="card note">경기 기록지가 있는 {t.goalRecorded.size}경기만 집계했습니다. 나머지 {t.matches.length - t.goalRecorded.size}경기(조별리그 대부분)는 득점자 기록이 없어 실제 득점왕과 다를 수 있습니다.</div>
      )}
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
