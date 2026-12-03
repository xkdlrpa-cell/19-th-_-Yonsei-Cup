import MatchCard from "../MatchCard";
import type { Tournament } from "@/lib/types";
import type { TournamentRules } from "@/lib/tournament-rules";
import { pomLabel } from "@/lib/league";
import { correctionsOf, kstDay } from "@/lib/corrections";

// 'YYYY-MM-DD' 글자에서 바로 읽는다 (서버 시간대와 무관하게 같은 날짜)
export const fmtDay = (d: string) => {
  const [y, mo, da] = d.split("-").map(Number);
  return `${mo}/${da} (${"일월화수목금토"[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()]})`;
};

// 경기 카드 밑에 붙는 득점자 줄. 자책골은 선수 이름 대신 개수만 (스코어와 득점자 수를 맞추려고)
export function scorersOf(t: Tournament, id: string) {
  const c = new Map<string, number>();
  let own = 0;
  for (const g of t.goals.filter((g) => g.matchId === id)) {
    if (g.ownGoal) own += g.goals;
    else c.set(g.player, (c.get(g.player) ?? 0) + g.goals);
  }
  return [...[...c].map(([p, n]) => (n > 1 ? `${p} ${n}` : p)), ...(own ? [`자책골 ${own}`] : [])];
}

// 경기 카드의 '정정됨 · 12/3' 표시와 기록지 주소
export function correctionProps(t: Tournament, slug: string, id: string) {
  const last = correctionsOf(t.corrections, id)[0];
  return last ? { corrected: kstDay(last.at), sheetHref: `/${slug}/sheet?match=${encodeURIComponent(id)}` } : {};
}

// 날짜별로 묶은 경기 (시간 순)
export function matchesByDate(t: Tournament) {
  const byDate = new Map<string, Tournament["matches"]>();
  for (const m of [...t.matches].sort((a, b) => (a.date + (a.time ?? "99")).localeCompare(b.date + (b.time ?? "99")))) {
    byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  }
  return byDate;
}

// 풀리그: 라운드별로 묶고, 라운드 없는 경기(승강전 등)는 날짜·단계 이름으로 따로 뒤에 둔다
function matchesByRound(t: Tournament) {
  const groups = new Map<string, Tournament["matches"]>();
  for (const m of [...t.matches].sort((a, b) => (a.date + (a.time ?? "99")).localeCompare(b.date + (b.time ?? "99")))) {
    const k = m.stageType === "league" && m.round ? `R${String(m.round).padStart(3, "0")}` : `Z${m.date}${m.stage}`;
    groups.set(k, [...(groups.get(k) ?? []), m]);
  }
  return [...groups].sort(([a], [b]) => a.localeCompare(b)).map(([k, ms]) => ({
    key: k,
    title: k.startsWith("R") ? `${Number(k.slice(1))}라운드` : ms[0].stage,
    sub: `${fmtDay(ms[0].date)} · ${ms.length}경기`,
    ms,
  }));
}

export default function ScheduleList({ t, rules, slug }: { t: Tournament; rules: TournamentRules; slug: string }) {
  const pom = pomLabel(rules);
  const groups = rules.format === "league"
    ? matchesByRound(t)
    : [...matchesByDate(t)].map(([date, ms]) => ({ key: date, title: fmtDay(date), sub: `${ms.length}경기`, ms }));
  return (
    <>
      {groups.map((g) => (
        <section key={g.key} className="day">
          <h3 className="day-head">{g.title}<span>{g.sub}</span></h3>
          <div className="grid">{g.ms.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(t, m.id)} pom={pom} slug={slug} {...correctionProps(t, slug, m.id)} />)}</div>
        </section>
      ))}
    </>
  );
}
