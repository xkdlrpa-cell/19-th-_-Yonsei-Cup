import { loadTournament } from "@/lib/data";
import MatchCard from "./MatchCard";

const fmt = (d: string) => {
  const dt = new Date(`${d}T00:00:00+09:00`);
  return `${dt.getMonth() + 1}/${dt.getDate()} (${"일월화수목금토"[dt.getDay()]})`;
};

export default function SchedulePage() {
  const t = loadTournament();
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
          <div className="grid">{ms.map((m) => <MatchCard key={m.id} m={m} />)}</div>
        </section>
      ))}
    </>
  );
}
