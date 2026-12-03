import MatchCard from "../MatchCard";
import type { Tournament } from "@/lib/types";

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

// 날짜별로 묶은 경기 (시간 순)
export function matchesByDate(t: Tournament) {
  const byDate = new Map<string, Tournament["matches"]>();
  for (const m of [...t.matches].sort((a, b) => (a.date + (a.time ?? "99")).localeCompare(b.date + (b.time ?? "99")))) {
    byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);
  }
  return byDate;
}

export default function ScheduleList({ t }: { t: Tournament }) {
  return (
    <>
      {[...matchesByDate(t)].map(([date, ms]) => (
        <section key={date} className="day">
          <h3 className="day-head">{fmtDay(date)}<span>{ms.length}경기</span></h3>
          <div className="grid">{ms.map((m) => <MatchCard key={m.id} m={m} scorers={scorersOf(t, m.id)} />)}</div>
        </section>
      ))}
    </>
  );
}
