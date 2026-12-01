import { getTournament } from "@/lib/data";

export const dynamic = "force-dynamic"; // 운영진이 고친 결과가 바로 보이도록 매 요청마다 읽는다
import MatchCard from "./MatchCard";

const fmt = (d: string) => {
  const dt = new Date(`${d}T00:00:00+09:00`);
  return `${dt.getMonth() + 1}/${dt.getDate()} (${"일월화수목금토"[dt.getDay()]})`;
};

export default async function SchedulePage({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const t = await getTournament((await searchParams).t);
  const scorersOf = (id: string) => {
    const c = new Map<string, number>();
    for (const g of t.goals.filter((g) => g.matchId === id)) c.set(g.player, (c.get(g.player) ?? 0) + g.goals);
    return [...c].map(([p, n]) => (n > 1 ? `${p} ${n}` : p));
  };
  const byDate = new Map<string, typeof t.matches>();
  for (const m of [...t.matches].sort((a, b) => (a.date + (a.time ?? "99")).localeCompare(b.date + (b.time ?? "99")))) {
    byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  }
  return (
    <>
      <h1>일정·결과</h1>
      <p className="muted">{t.name} · {t.teams.length}팀 · {t.matches.length}경기 · 연세대 신촌캠퍼스 대운동장</p>
      {[...byDate].map(([date, ms]) => (
        <section key={date}>
          <h2>{fmt(date)}</h2>
          <div className="grid">{ms.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(m.id)} />)}</div>
        </section>
      ))}
    </>
  );
}
