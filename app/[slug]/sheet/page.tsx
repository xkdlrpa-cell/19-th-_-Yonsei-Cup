import Link from "next/link";
import { loadTournamentPage } from "../context";
import { pomLabel, stageLabel } from "@/lib/league";
import { minuteKey } from "@/lib/match-input";
import type { Card, Goal, Match } from "@/lib/types";
import { correctionsOf, type Correction } from "@/lib/corrections";
import PrintButton from "./PrintButton";
import TestBanner from "../../TestBanner";

// 확정된 경기 기록지: 종이 기록지와 비슷한 한 장짜리 화면. 브라우저 인쇄로 PDF 저장·출력.
// /<대회>/sheet?match=R1-1  경기 하나 / ?date=2026-03-22  그날 경기 전부(경기마다 한 장)
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ match?: string; date?: string }> };

export default async function SheetPage({ params, searchParams }: Props) {
  const { meta, t } = await loadTournamentPage({ params });
  const q = await searchParams;
  const matches = t.matches
    .filter((m) => (q.match ? m.id === q.match : q.date ? m.date === q.date : false))
    .sort((a, b) => (a.date + (a.time ?? "") + a.id).localeCompare(b.date + (b.time ?? "") + b.id));
  const dates = [...new Set(t.matches.filter((m) => m.homeScore !== null).map((m) => m.date))].sort();

  if (matches.length === 0) {
    return (
      <div className="page-head sheet-pick">
        <h1>경기 기록지</h1>
        <p>날짜를 고르면 그날 확정된 경기 기록을 한 장씩 모아 인쇄할 수 있습니다.</p>
        <div className="sheet-dates">{dates.map((d) => <Link key={d} href={`/${meta.slug}/sheet?date=${d}`}>{d.replaceAll("-", ".")}</Link>)}</div>
      </div>
    );
  }
  const label = pomLabel(meta.rules);
  return (
    <div className="sheet-wrap">
      <TestBanner meta={meta} />
      <div className="sheet-toolbar">
        <span>{q.date ? `${q.date.replaceAll("-", ".")} · ${matches.length}경기` : `${matches[0].id} 경기 기록`}</span>
        <PrintButton />
      </div>
      {matches.map((m) => <Sheet key={m.id} name={meta.name} m={m} goals={t.goals.filter((g) => g.matchId === m.id)} cards={t.cards.filter((c) => c.matchId === m.id)} pom={label} corrections={correctionsOf(t.corrections, m.id)} />)}
    </div>
  );
}

const kst = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-");

function Sheet({ name, m, goals, cards, pom, corrections }: { name: string; m: Match; goals: Goal[]; cards: Card[]; pom: string; corrections: Correction[] }) {
  const side = (team: string) => goals.filter((g) => g.team === team).sort((a, b) => minuteKey(a.minute ?? "") - minuteKey(b.minute ?? ""));
  const done = m.homeScore !== null;
  // 기록지에 경기 분 대신 시각(18:54)으로 적은 대회면 칸 이름도 '시각'
  const clock = [...goals, ...cards].some((x) => /^\d{1,2}:\d{2}$/.test(x.minute ?? ""));
  const minLabel = clock ? "시각" : "분";
  return (
    <article className="sheet">
      <header className="sheet-head">
        <div>
          <div className="sheet-org">{name}</div>
          <h2>경기 기록지</h2>
        </div>
        <dl>
          <div><dt>경기</dt><dd>{m.id} · {stageLabel(m)}</dd></div>
          <div><dt>일시</dt><dd>{m.date.replaceAll("-", ".")}{m.time ? ` ${m.time}` : ""}</dd></div>
          {m.venue && <div><dt>장소</dt><dd>{m.venue}</dd></div>}
        </dl>
      </header>
      <table className="sheet-score">
        <tbody>
          <tr><th>{m.home}</th><td>{done ? `${m.homeScore} : ${m.awayScore}` : "결과 미확정"}</td><th>{m.away}</th></tr>
        </tbody>
      </table>
      {m.homePk !== null && <p className="sheet-sub">승부차기 {m.homePk} : {m.awayPk}</p>}
      {m.forfeit && <p className="sheet-sub">몰수{m.originalHomeScore !== null ? ` (실제 경기 ${m.originalHomeScore}:${m.originalAwayScore})` : ""}</p>}
      {m.excluded && <p className="sheet-sub">순위 계산 제외{m.excludedReason ? `: ${m.excludedReason}` : ""}</p>}

      <h3>득점</h3>
      <table className="sheet-table">
        <thead><tr><th>팀</th><th>{minLabel}</th><th>배번</th><th>득점자</th><th>도움</th></tr></thead>
        <tbody>
          {[m.home, m.away].flatMap((team) => side(team).map((g, i) => (
            <tr key={`${team}-${i}`}><td>{team}</td><td>{g.minute ?? ""}</td><td>{g.shirtNumber ?? ""}</td><td>{g.player}{g.goals > 1 ? ` (${g.goals}골)` : ""}{g.ownGoal ? " (자책)" : ""}</td><td>{g.assist ? `${g.assistNumber ? g.assistNumber + " " : ""}${g.assist}` : ""}</td></tr>
          )))}
          {goals.length === 0 && <tr><td colSpan={5} className="sheet-none">득점 기록 없음</td></tr>}
        </tbody>
      </table>

      <h3>경고·퇴장</h3>
      <table className="sheet-table">
        <thead><tr><th>팀</th><th>{minLabel}</th><th>배번</th><th>선수</th><th>구분</th></tr></thead>
        <tbody>
          {cards.slice().sort((a, b) => minuteKey(a.minute ?? "") - minuteKey(b.minute ?? "")).map((c, i) => (
            <tr key={i}><td>{c.team}</td><td>{c.minute ?? ""}</td><td>{c.shirtNumber ?? ""}</td><td>{c.player ?? ""}</td><td>{c.card}</td></tr>
          ))}
          {cards.length === 0 && <tr><td colSpan={5} className="sheet-none">경고·퇴장 없음</td></tr>}
        </tbody>
      </table>

      <dl className="sheet-foot">
        <div><dt>{pom}</dt><dd>{m.zdp ? `${m.zdp.team} ${m.zdp.number ? m.zdp.number + " " : ""}${m.zdp.name}` : "-"}</dd></div>
        {m.note && <div><dt>메모</dt><dd>{m.note}</dd></div>}
        <div><dt>마지막 수정</dt><dd>{kst(m.updatedAt)}</dd></div>
      </dl>
      {corrections.length > 0 && (
        <section className="sheet-fix" id="corrections">
          <h3>정정 기록</h3>
          <ol>
            {corrections.map((c, i) => (
              <li key={i}>
                <div className="sheet-fix-head"><b>{kst(c.at)}</b><span>{c.category}</span></div>
                <ul>{c.lines.map((l, j) => <li key={j}>{l}</li>)}</ul>
              </li>
            ))}
          </ol>
        </section>
      )}
      <p className="sheet-src">Roundlog에 확정된 기록으로 만든 문서입니다. 확정 뒤 고친 내용은 정정 기록으로 날짜·사유와 함께 남습니다.</p>
    </article>
  );
}
