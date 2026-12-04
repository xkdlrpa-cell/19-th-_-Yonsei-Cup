import TestBanner from "../../TestBanner";
import { loadTournamentPage, type SlugParams } from "../context";
import TeamName from "../../TeamName";
import Link from "next/link";
import FormChips from "../FormChips";
import { teamHref } from "@/lib/team";

export const dynamic = "force-dynamic"; // 비공개 대회는 로그인 쿠키로 권한을 확인하므로 요청마다 그린다. 공개 대회 DB 결과는 서버 보관본(lib/data.ts)에서 바로 가져온다
import { computeGroupStandings } from "@/lib/standings";
import { formOf } from "@/lib/summary";
import { describeTiebreakers } from "@/lib/tournament-rules";

export default async function StandingsPage(props: SlugParams) {
  const { meta, t } = await loadTournamentPage(props);
  if (meta.rules.format === "league") return <LeagueStandings meta={meta} t={t} />;
  const groups = computeGroupStandings(t.teams, t.matches, t.manualOrder, meta.rules);
  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head"><h1>조별 순위</h1>
      <p>순위 기준: {describeTiebreakers(meta.rules, { short: true })}</p></div>
      <div className="legend std-meta">
        <span><i style={{ background: "var(--accent)" }} />1위 → 1위부 8강</span>
        <span><i style={{ background: "var(--q2)" }} />2위 → 2위부 8강</span>
      <details className="rules-more">
        <summary>순위 규정 자세히</summary>
        <p>경기 결과에서 자동 계산합니다. 순위 기준: {describeTiebreakers(meta.rules)}. 조 1위는 1위부, 2위는 2위부 8강에 나가고 3위는 탈락합니다.</p>
        <p><span className="form"><span className="W">W</span><span className="D">D</span><span className="L">L</span></span> 결과 칸(W 승 · D 무 · L 패)은 조별 경기 결과를 치른 순서대로(왼쪽부터) 보여 줍니다. 칸에 마우스를 올리거나 누르면 상대와 스코어가 나옵니다. 팀 이름을 누르면 팀 페이지로 갑니다. 득실은 골득실(득점 − 실점)입니다.</p>
      </details>
      </div>
      <div className="grid wide">
        {Object.entries(groups).map(([g, rows]) => (
          <div className="card group" key={g}>
            <div className="group-head"><span>GROUP</span>{g}조</div>
            <table>
              <thead><tr><th>#</th><th style={{ textAlign: "left" }}>팀</th><th className="d">경기</th><th className="d">승</th><th className="d">무</th><th className="d">패</th><th className="d">득점</th><th className="d">실점</th><th><abbr title="골득실 (득점 − 실점)">득실</abbr></th><th className="pts">승점</th><th>결과</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team} data-team={r.team} data-rank={r.rank} data-points={r.points} className={r.rank === 1 ? "q1" : r.rank === 2 ? "q2" : "out"}>
                    <td className="rk">{r.rank}</td>
                    <td className="team"><Link className="team-link" href={teamHref(meta.slug, r.team)}>{r.team}</Link>{r.tiedWith.length > 0 && <span className="note"> (동률·운영진 지정 필요)</span>}
                      <span className="sub">{r.played}경기 {r.won}승 {r.drawn}무 {r.lost}패 · {r.gf}득 {r.ga}실</span></td>
                    <td className="d">{r.played}</td><td className="d">{r.won}</td><td className="d">{r.drawn}</td><td className="d">{r.lost}</td>
                    <td className="d">{r.gf}</td><td className="d">{r.ga}</td>
                    <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                    <td className="pts">{r.points}</td>
                    <td><FormChips items={formOf(r.team, t.matches)} sheetBase={`/${meta.slug}/sheet`} /></td>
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

type Loaded = Pick<Awaited<ReturnType<typeof loadTournamentPage>>, "meta" | "t">;

// 풀리그: 표 하나. 승강 구간은 대회 설정(rules.zones)에 있을 때만 표시
function LeagueStandings({ meta, t }: Loaded) {
  const rows = Object.values(computeGroupStandings(t.teams, t.matches, t.manualOrder, meta.rules))[0] ?? [];
  const z = meta.rules.zones;
  const zone = (rank: number) => (z && rank <= z.promote ? "up" : z && rank > rows.length - z.relegate ? "down" : "");
  const pending = t.matches.filter((m) => m.stageType === "league" && m.homeScore === null).length;
  const rounds = new Set(t.matches.filter((m) => m.stageType === "league" && m.homeScore !== null).map((m) => m.round)).size;
  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head"><h1>리그 순위</h1>
      <p>순위 기준: {describeTiebreakers(meta.rules, { short: true })}{rounds > 0 && ` · ${rounds}라운드까지 반영`}</p></div>
      <div className="legend std-meta">
        {z && z.promote > 0 && <span><i style={{ background: "var(--accent)" }} />{z.promoteLabel}</span>}
        {z && z.relegate > 0 && <span><i style={{ background: "var(--q2)" }} />{z.relegateLabel}</span>}
      <details className="rules-more">
        <summary>순위 규정 자세히</summary>
        <p>경기 결과에서 자동 계산합니다. 순위 기준: {describeTiebreakers(meta.rules)}. 리그 경기만 셈하고, 승강 플레이오프·승강전은 순위에 넣지 않습니다.</p>
        <p><span className="form"><span className="W">W</span><span className="D">D</span><span className="L">L</span></span> 결과 칸(W 승 · D 무 · L 패)은 최근 5경기를 치른 순서대로(왼쪽부터) 보여 줍니다. 칸에 마우스를 올리거나 누르면 상대와 스코어가 나옵니다. 팀 이름을 누르면 팀 페이지로 갑니다. 득실은 골득실(득점 − 실점)입니다.</p>
      </details>
      </div>
      <div className="card group league">
        <table>
          <thead><tr><th>#</th><th style={{ textAlign: "left" }}>팀</th><th className="d">경기</th><th className="d">승</th><th className="d">무</th><th className="d">패</th><th className="d">득점</th><th className="d">실점</th><th><abbr title="골득실 (득점 − 실점)">득실</abbr></th><th className="pts">승점</th><th>결과</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team} data-team={r.team} data-rank={r.rank} data-points={r.points} className={[zone(r.rank) === "up" ? "q1" : zone(r.rank) === "down" ? "q2" : "", r.rank <= 3 ? `top${r.rank}` : ""].filter(Boolean).join(" ") || undefined}>
                <td className="rk">{r.rank}</td>
                <td className="team"><Link className="team-link" href={teamHref(meta.slug, r.team)}><TeamName name={r.team} /></Link>{r.tiedWith.length > 0 && <span className="note"> (동률·운영진 지정 필요)</span>}
                  <span className="sub">{r.played}경기 {r.won}승 {r.drawn}무 {r.lost}패 · {r.gf}득 {r.ga}실</span></td>
                <td className="d">{r.played}</td><td className="d">{r.won}</td><td className="d">{r.drawn}</td><td className="d">{r.lost}</td>
                <td className="d">{r.gf}</td><td className="d">{r.ga}</td>
                <td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td>
                <td className="pts">{r.points}</td>
                <td><FormChips items={formOf(r.team, t.matches).filter((f) => t.matches.find((m) => m.id === f.id)?.stageType === "league").slice(-5)} sheetBase={`/${meta.slug}/sheet`} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {pending > 0 && <div className="note">결과 미입력 리그 경기 {pending}개</div>}
      </div>
    </>
  );
}
