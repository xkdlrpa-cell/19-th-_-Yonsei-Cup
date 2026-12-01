import type { Match } from "@/lib/types";
import { winnerOf } from "@/lib/standings";

export default function MatchCard({ m, scorers = [] }: { m: Match; scorers?: string[] }) {
  const w = winnerOf(m);
  const played = m.homeScore !== null;
  const label = m.stage === "조별리그" ? `${m.group}조` : `${m.division} ${m.stage}`;
  const side = (team: string) => (!played || !w ? "" : w === team ? "win" : "lose");
  return (
    <div className="card mc">
      <div className="meta">
        <span className="tag">{label}</span>
        <span>{m.time ?? (m.forfeit ? "경기 미진행" : "시간 미정")}</span>
        {m.forfeit && <span className="tag warn">몰수</span>}
        <span className="mid">{m.id}</span>
      </div>
      <div className="match">
        <span className={`team home ${side(m.home)}`}>{m.home}</span>
        <span className={`score ${played ? "" : "pending"}`}>
          {played ? <>{m.homeScore}<i>:</i>{m.awayScore}</> : "VS"}
        </span>
        <span className={`team away ${side(m.away)}`}>{m.away}</span>
      </div>
      {m.homePk !== null && <div className="pk">승부차기 {m.homePk} : {m.awayPk}</div>}
      {(scorers.length > 0 || m.zdp) && (
        <div className="extra">
          {scorers.length > 0 && <div><em>득점</em>{scorers.join(", ")}</div>}
          {m.zdp && <div><em>ZDP</em>{m.zdp.team} {m.zdp.number}번 {m.zdp.name}</div>}
        </div>
      )}
      {m.forfeit && (
        <div className="note">
          {w === m.home ? m.away : m.home} 몰수패 · 공식 스코어 {m.homeScore}:{m.awayScore}
          {m.originalHomeScore !== null && ` (실제 경기 ${m.originalHomeScore}:${m.originalAwayScore})`}
        </div>
      )}
      {m.excluded && <div className="note">순위 계산 제외{m.excludedReason ? ` · ${m.excludedReason}` : ""}</div>}
      {!played && !m.forfeit && <div className="note subtle">결과 미입력</div>}
    </div>
  );
}
