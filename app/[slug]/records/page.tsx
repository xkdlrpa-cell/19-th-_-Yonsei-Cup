import Link from "next/link";
import TestBanner from "../../TestBanner";
import PlayerName from "../../PlayerName";
import { loadTournamentPage, type SlugParams } from "../context";
import { goalCoverage } from "@/lib/scorers";
import { pomLabel, statsScope } from "@/lib/league";
import {
  computePlayerRecords, computeTeamRecords, hasAssistData, perGame, PLAYER_CATS, rankPlayers, sortTeams, TEAM_SORTS, teamLeaders,
  type PlayerCat, type TeamSort,
} from "@/lib/records";

export const dynamic = "force-dynamic"; // 탭·항목을 주소(?tab=)로 고르므로 요청마다 그린다. DB 결과는 서버 캐시(lib/data.ts)에서 바로 가져온다

type Props = SlugParams & { searchParams: Promise<{ tab?: string; sort?: string; cat?: string }> };

// 기록 화면 (레퍼런스: 네이버 스포츠·K리그 기록 탭의 팀 기록/선수 기록 구분, 항목 칩 + 순위표)
export default async function RecordsPage(props: Props) {
  const { meta, t: all } = await loadTournamentPage(props);
  const t = statsScope(all, meta.rules); // 풀리그는 리그 경기만 집계 (승강전 제외)
  const sp = await props.searchParams;
  const tab = sp.tab === "player" ? "player" : "team";
  const base = `/${meta.slug}/records`;
  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head"><h1>기록</h1>
        <p>경기 결과와 경기 기록지에서 자동으로 집계합니다.</p></div>
      <nav className="rec-tabs" aria-label="기록 종류">
        <Link href={`${base}?tab=team`} className={tab === "team" ? "on" : ""} aria-current={tab === "team" ? "page" : undefined} scroll={false}>팀 기록</Link>
        <Link href={`${base}?tab=player`} className={tab === "player" ? "on" : ""} aria-current={tab === "player" ? "page" : undefined} scroll={false}>선수 기록</Link>
      </nav>
      {tab === "team" ? <TeamTab t={t} base={base} sort={sp.sort} league={meta.rules.format === "league"} /> : <PlayerTab t={t} meta={meta} base={base} cat={sp.cat} />}
    </>
  );
}

type T = Awaited<ReturnType<typeof loadTournamentPage>>["t"];
type M = Awaited<ReturnType<typeof loadTournamentPage>>["meta"];
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));

function TeamTab({ t, base, sort: raw, league }: { t: T; base: string; sort?: string; league: boolean }) {
  const sort: TeamSort = raw && raw in TEAM_SORTS ? (raw as TeamSort) : "gf";
  const all = computeTeamRecords(t.teams, t.matches, t.cards);
  const rows = sortTeams(all, sort);
  const leaders = teamLeaders(all, t.matches);
  const cov = goalCoverage(t.matches, t.goals);
  const forfeits = t.matches.filter((m) => m.forfeit).map((m) => m.id);
  // 모바일에선 득점·실점·득실만 기본으로 두고, 고른 항목 칸은 항상 보이게 한다
  const col = (on: boolean) => (on ? "on" : "d");
  if (!rows.length) return <div className="card empty">아직 결과가 입력된 경기가 없습니다.</div>;
  return (
    <>
      <div className="leaders">
        {leaders.map((l) => (
          <div className="card leader" key={l.label}>
            <div className="leader-label">{l.label}</div>
            <div className="leader-main">
              {l.teams.length > 3 ? <span className="leader-name">{l.teams.length}팀 공동</span> : l.teams.length > 0 && <span className="leader-name">{l.teams[0]}{l.teams.length > 1 && <small> 외 {l.teams.length - 1}팀</small>}</span>}
              <span className="leader-value">{l.value}</span>
            </div>
            <div className="leader-sub">{l.teams.length > 1 && l.teams.length <= 3 ? `공동: ${l.teams.join(", ")}` : l.sub}</div>
          </div>
        ))}
      </div>
      <div className="chips" aria-label="정렬 기준">
        {(Object.keys(TEAM_SORTS) as TeamSort[]).map((k) => (
          <Link key={k} href={`${base}?tab=team&sort=${k}`} className={k === sort ? "on" : ""} aria-current={k === sort ? "true" : undefined} scroll={false}>
            {k === "cards" ? "페어플레이" : k === "ga" ? "최소 실점" : TEAM_SORTS[k].label}
          </Link>
        ))}
      </div>
      <div className="card group rec">
        <table>
          <thead><tr>
            <th>#</th><th style={{ textAlign: "left" }}>팀</th><th className="d">경기</th>
            <th className={sort === "gf" ? "on" : ""}>득점</th>
            <th className={sort === "ga" ? "on" : ""}>실점</th>
            <th className={sort === "gd" ? "on" : ""}><abbr title="골득실 (득점 − 실점)">득실</abbr></th>
            <th className={col(sort === "cs")}>무실점</th>
            <th className={col(sort === "cards")}>경고</th>
            <th className={col(sort === "cards")}>퇴장</th>
          </tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team}>
                <td className="rk">{r.rank}</td>
                <td className="team"><b>{r.team}</b>
                  <span className="sub">{league ? "" : `${r.group}조 · `}{r.played}경기 · 경기당 {perGame(r.gf, r.played).toFixed(1)}득 {perGame(r.ga, r.played).toFixed(1)}실</span></td>
                <td className="d">{r.played}</td>
                <td className={sort === "gf" ? "on" : ""}>{r.gf}</td>
                <td className={sort === "ga" ? "on" : ""}>{r.ga}</td>
                <td className={sort === "gd" ? "on" : ""}>{sign(r.gd)}</td>
                <td className={col(sort === "cs")}>{r.cleanSheets}</td>
                <td className={col(sort === "cards")}>{r.yellow}</td>
                <td className={col(sort === "cards")}>{r.red}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted">
        득점·실점·무실점은 정규 시간 스코어 기준이며 승부차기 골은 넣지 않습니다.
        {forfeits.length > 0 && ` 몰수 경기(${forfeits.join(", ")})는 실제로 치르지 않아 빠집니다.`}
        {" "}최소 실점은 팀마다 경기 수가 달라 경기당 실점으로 줄 세웁니다.
      </p>
      <p className="muted">
        경고·퇴장은 경기 기록지가 입력된 경기만 셉니다{cov.complete < cov.total ? " (아직 일부 경기만 입력돼 페어플레이 순서는 참고용)" : ""}.
        페어플레이 순서는 경고 1점·퇴장 3점이 적은 순입니다.
      </p>
    </>
  );
}

function PlayerTab({ t, meta, base, cat: raw }: { t: T; meta: M; base: string; cat?: string }) {
  const assists = hasAssistData(t.goals);
  const cats = (Object.keys(PLAYER_CATS) as PlayerCat[]).filter((k) => assists || (k !== "assists" && k !== "points"));
  const cat: PlayerCat = raw && (cats as string[]).includes(raw) ? (raw as PlayerCat) : "goals";
  const all = computePlayerRecords(t.goals, t.cards, t.matches);
  const rows = rankPlayers(all, cat);
  const cov = goalCoverage(t.matches, t.goals);
  const partial = cov.complete < cov.total;
  const sheetBased = cat !== "zdp"; // ZDP는 경기 결과 게시물에서 와서 전 경기가 다 있다
  const zdpMissing = t.matches.filter((m) => m.homeScore !== null && !m.zdp).length;

  const top = (c: PlayerCat) => rankPlayers(all, c).filter((r) => r.rank === 1);
  const leaderCats: PlayerCat[] = assists ? ["goals", "assists", "zdp"] : ["goals", "zdp"];
  const pom = pomLabel(meta.rules);

  return (
    <>
      {partial && (
        <div className="card coverage">
          <div className="cov-title"><b>{cov.complete}/{cov.total}경기 집계</b> · 개인 기록은 부분 집계</div>
          <div className="muted">득점·{assists ? "도움·" : ""}경고는 경기 기록지가 입력된 경기만 셉니다. 나머지 {cov.total - cov.complete}경기는 개인 기록이 없어 아래 순위는 대회 전체 순위가 아닙니다.</div>
        </div>
      )}
      <div className="leaders">
        {leaderCats.map((c) => {
          const ps = top(c);
          const unit = PLAYER_CATS[c].unit;
          return (
            <div className="card leader" key={c}>
              <div className="leader-label">{c === "zdp" ? `최다 ${pom}` : `${PLAYER_CATS[c].label} 1위`}{c !== "zdp" && partial && <span className="leader-tag">부분 집계</span>}</div>
              {ps.length === 0 ? <div className="leader-sub">기록 없음</div> : (
                <>
                  <div className="leader-main">
                    <span className="leader-name">{ps.length > 3 ? `${ps.length}명 공동` : <><PlayerName name={ps[0].player} />{ps.length > 1 && <small> 외 {ps.length - 1}명</small>}</>}</span>
                    <span className="leader-value">{PLAYER_CATS[c].key(ps[0])}<small>{unit}</small></span>
                  </div>
                  <div className="leader-sub">{ps.length > 3 ? "모두 같은 기록" : ps.length > 1 ? `공동: ${ps.map((p) => `${p.player.replace(/\?+/g, "○")}(${p.team})`).join(", ")}` : ps[0].team}</div>
                </>
              )}
            </div>
          );
        })}
      </div>
      <div className="chips" aria-label="기록 항목">
        {cats.map((k) => (
          <Link key={k} href={`${base}?tab=player&cat=${k}`} className={k === cat ? "on" : ""} aria-current={k === cat ? "true" : undefined} scroll={false}>{k === "zdp" ? pom : PLAYER_CATS[k].label}</Link>
        ))}
      </div>
      {rows.length === 0 ? (
        <div className="card empty">아직 {cat === "zdp" ? pom : PLAYER_CATS[cat].label} 기록이 없습니다. 운영진이 경기 기록지를 입력하면 여기에 자동으로 집계됩니다.</div>
      ) : (
        <div className="card group rec">
          <table>
            <thead><tr>
              <th>#</th><th style={{ textAlign: "left" }}>선수</th><th className="d" style={{ textAlign: "left" }}>팀</th>
              {cat === "goals" && <><th className="on">득점</th>{assists && <th>도움</th>}</>}
              {(cat === "assists" || cat === "points") && <><th className={cat === "points" ? "d" : ""}>득점</th><th className={cat === "assists" ? "on" : ""}>도움</th><th className={cat === "points" ? "on" : ""}>공격P</th></>}
              {cat === "zdp" && <th className="on">{pom}</th>}
              {cat === "cards" && <><th>경고</th><th>퇴장</th></>}
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.team + r.player}>
                  <td className="rk">{r.rank}</td>
                  <td className="team"><PlayerName name={r.player} /><span className="sub">{r.team}</span></td>
                  <td className="team muted-cell d">{r.team}</td>
                  {cat === "goals" && <><td className="on">{r.goals}</td>{assists && <td>{r.assists}</td>}</>}
                  {(cat === "assists" || cat === "points") && <><td className={cat === "points" ? "d" : ""}>{r.goals}</td><td className={cat === "assists" ? "on" : ""}>{r.assists}</td><td className={cat === "points" ? "on" : ""}>{r.points}</td></>}
                  {cat === "zdp" && <td className="on">{r.zdp}</td>}
                  {cat === "cards" && <><td>{r.yellow}</td><td>{r.red}</td></>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cat === "goals" && <p className="muted">자책골은 개인 득점에서 뺍니다. 몰수 경기는 집계 대상이 아닙니다.</p>}
      {cat === "goals" && meta.id === "19" && <p className="muted">득점왕 시상: ZD 상품권 5만 원(조별리그 득점 포함).</p>}
      {cat === "zdp" && <p className="muted">{pom}는 경기마다 1명을 뽑습니다.{zdpMissing > 0 && ` ${pom}가 입력되지 않은 경기 ${zdpMissing}개는 빠져 있습니다.`}</p>}
      {cat === "cards" && <p className="muted">경고 1점·퇴장 3점으로 합한 순서입니다. 이름 없이 적힌 카드는 팀 기록에만 들어갑니다.</p>}
      {!assists && cat === "goals" && <p className="muted">도움 기록은 아직 없습니다. 기록지에 도움이 적혀 입력되면 도움·공격포인트 항목이 함께 나타납니다.</p>}
      {sheetBased && partial && <p className="muted">개인 기록 없는 경기 ({cov.missing.length}): {cov.missing.join(", ")}</p>}
    </>
  );
}
