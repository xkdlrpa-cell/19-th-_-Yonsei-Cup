import Link from "next/link";
import { notFound } from "next/navigation";
import TestBanner from "../../../TestBanner";
import PlayerName from "../../../PlayerName";
import { loadTournamentPage } from "../../context";
import { fmtDay } from "../../ScheduleList";
import { computeGroupStandings } from "@/lib/standings";
import { computePlayerRecords, hasAssistData } from "@/lib/records";
import { pomLabel, stageLabel, statsScope } from "@/lib/league";
import { teamOverview } from "@/lib/team";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; name: string }> };

// 팀 페이지: 그 팀의 순위·성적, 남은 경기, 지난 결과, 선수 기록(득점·도움·MOM·경고)
export default async function TeamPage({ params }: Props) {
  const p = await params;
  const { meta, t } = await loadTournamentPage({ params: Promise.resolve({ slug: p.slug }) });
  const team = decodeURIComponent(p.name);
  const info = t.teams.find((x) => x.name === team);
  if (!info) notFound();

  const pom = pomLabel(meta.rules);
  const league = meta.rules.format === "league";
  const standings = computeGroupStandings(t.teams, t.matches, t.manualOrder, meta.rules);
  const group = Object.entries(standings).find(([, rows]) => rows.some((r) => r.team === team));
  const row = group?.[1].find((r) => r.team === team);
  const { results, upcoming, excluded, record } = teamOverview(t, team);

  const scoped = statsScope(t, meta.rules);
  const players = computePlayerRecords(scoped.goals, scoped.cards, scoped.matches)
    .filter((r) => r.team === team && (r.goals || r.assists || r.zdp || r.yellow || r.red))
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists || b.zdp - a.zdp || a.player.localeCompare(b.player, "ko"));
  const assists = hasAssistData(scoped.goals);
  const corrected = new Set((t.corrections ?? []).map((c) => c.matchId));
  // 비프로 '전체 경기' 목록처럼 한 줄에 한 경기. 누르면 경기 기록지
  const matchRow = (m: (typeof results)[number]) => {
    const played = m.homeScore !== null;
    const mine = m.home === team ? m.homeScore : m.awayScore;
    const theirs = m.home === team ? m.awayScore : m.homeScore;
    const pk = m.homePk !== null && m.awayPk !== null ? (m.home === team ? m.homePk - m.awayPk : m.awayPk - m.homePk) : 0;
    const res = !played ? "" : mine! > theirs! || (mine === theirs && pk > 0) ? "W" : mine! < theirs! || (mine === theirs && pk < 0) ? "L" : "D";
    const inner = (
      <>
        <span className="tl-date">{fmtDay(m.date)}<small>{m.round ? `${m.round}R` : stageLabel(m)}{m.time ? ` · ${m.time}` : ""}</small></span>
        <span className="tl-vs">
          <span className={`h ${m.home === team ? "me" : ""}`}>{m.home}</span>
          <span className={`tl-score ${res}`}>{played ? `${m.homeScore} : ${m.awayScore}` : "VS"}</span>
          <span className={`a ${m.away === team ? "me" : ""}`}>{m.away}</span>
        </span>
        <span className="tl-side">
          {m.forfeit && <span className="tl-tag">몰수</span>}
          {corrected.has(m.id) && <span className="tl-tag">정정됨</span>}
          {m.homePk !== null && <span className="tl-tag">PK {m.homePk}:{m.awayPk}</span>}
          {res && <span className={`tl-res ${res}`} aria-label={res === "W" ? "승" : res === "D" ? "무" : "패"}>{res}</span>}
        </span>
      </>
    );
    return played
      ? <Link key={m.id} className="tl-row" href={`/${meta.slug}/sheet?match=${encodeURIComponent(m.id)}`}>{inner}</Link>
      : <div key={m.id} className="tl-row">{inner}</div>;
  };

  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head team-head">
        <p className="team-kicker"><Link href={`/${meta.slug}/standings`}>{league ? "리그 순위" : "조별 순위"}</Link>{!league && info.group ? ` · ${info.group}조` : ""}{info.affiliation ? ` · ${info.affiliation}` : ""}</p>
        <h1>{team}</h1>
        {row && <p>{league ? "" : `${info.group}조 `}{row.rank}위 · 승점 {row.points}</p>}
      </div>

      <div className="team-stats card">
        {[["경기", record.played], ["승", record.won], ["무", record.drawn], ["패", record.lost], ["득점", record.gf], ["실점", record.ga],
          ["득실", record.gf - record.ga > 0 ? `+${record.gf - record.ga}` : record.gf - record.ga]].map(([k, v]) => (
          <div key={k}><b>{v}</b><span>{k}</span></div>
        ))}
      </div>
      <p className="muted team-note">결과가 나온 경기 전부(토너먼트·승강전 포함, 공식 스코어 기준)로 셉니다. 순위표 승점은 {league ? "리그" : "조별"} 경기만 셉니다.</p>

      {upcoming.length > 0 && (
        <section className="day">
          <h3 className="day-head">남은 경기<span>{upcoming.length}경기</span></h3>
          <div className="card tl">{upcoming.map(matchRow)}</div>
        </section>
      )}

      <section className="day">
        <h3 className="day-head">경기 결과<span>최근 경기부터 · 누르면 경기 기록</span></h3>
        {results.length === 0 ? <div className="card empty">아직 결과가 없습니다.</div> : <div className="card tl">{results.map(matchRow)}</div>}
      </section>

      {excluded.length > 0 && (
        <section className="day">
          <h3 className="day-head">순위 계산 제외 경기<span>{excluded.length}경기</span></h3>
          <div className="card tl">{excluded.map(matchRow)}</div>
        </section>
      )}

      <section className="day">
        <h3 className="day-head">선수 기록<span>기록지가 입력된 경기 기준</span></h3>
        {players.length === 0 ? <div className="card empty">아직 선수 기록이 없습니다.</div> : (
          <div className="card rec team-players">
            <table>
              <thead><tr><th style={{ textAlign: "left" }}>선수</th><th>득점</th>{assists && <th>도움</th>}<th>{pom}</th><th>경고</th><th>퇴장</th></tr></thead>
              <tbody>
                {players.map((r) => (
                  <tr key={r.player}>
                    <td className="team">{r.number && <span className="num">{r.number}</span>}<PlayerName name={r.player} /></td>
                    <td>{r.goals || "-"}</td>{assists && <td>{r.assists || "-"}</td>}<td>{r.zdp || "-"}</td><td>{r.yellow || "-"}</td><td>{r.red || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
