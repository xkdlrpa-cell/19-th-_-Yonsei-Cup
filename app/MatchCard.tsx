import type { Match } from "@/lib/types";
import { winnerOf } from "@/lib/standings";

export default function MatchCard({ m, scorers = [] }: { m: Match; scorers?: string[] }) {
  const w = winnerOf(m);
  const played = m.homeScore !== null;
  const label = m.stage === "조별리그" ? `${m.group}조` : `${m.division} ${m.stage}`;
  return (
    <div className="card">
      <div className="meta">
        <span>{m.time ?? (m.forfeit ? "경기 미진행" : "시간 미정")}</span>
        <span className="tag">{label}</span>
        <span>{m.id}</span>
        {m.forfeit && <span className="tag">몰수</span>}
      </div>
      <div className="match">
        <span className={`home ${w === m.home ? "win" : ""}`}>{m.home}</span>
        <span className="score">
          {played ? `${m.homeScore} : ${m.awayScore}` : "vs"}
          {m.homePk !== null && <div className="muted">PK {m.homePk}:{m.awayPk}</div>}
        </span>
        <span className={w === m.away ? "win" : ""}>{m.away}</span>
      </div>
      {scorers.length > 0 && <div className="zdp">득점 · {scorers.join(", ")}</div>}
      {m.zdp && <div className="zdp">ZDP 수훈선수 · {m.zdp.team} {m.zdp.number}번 {m.zdp.name}</div>}
      {m.forfeit && (
        <div className="note">
          {w === m.home ? m.away : m.home} 몰수패 · 공식 스코어 {m.homeScore}:{m.awayScore}
          {m.originalHomeScore !== null && ` (실제 경기 ${m.originalHomeScore}:${m.originalAwayScore})`}
        </div>
      )}
      {m.excluded && <div className="note">순위 계산 제외{m.excludedReason ? ` · ${m.excludedReason}` : ""}</div>}
      {!played && <div className="note">결과 미입력</div>}
    </div>
  );
}
