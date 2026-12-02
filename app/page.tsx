import Link from "next/link";
import PlatformChrome from "./PlatformChrome";
import { listTournaments, type TournamentMeta } from "@/lib/tournaments";
import { PLATFORM } from "@/lib/platform";

export const dynamic = "force-dynamic";

const day = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;
const period = (m: TournamentMeta) =>
  m.startDate ? `${m.startDate.slice(0, 4)}. ${day(m.startDate)}${m.endDate ? ` – ${day(m.endDate)}` : ""}` : "일정 미정";

const SECTIONS: { status: TournamentMeta["status"]; title: string }[] = [
  { status: "진행", title: "진행 중인 대회" },
  { status: "준비", title: "예정된 대회" },
  { status: "종료", title: "지난 대회" },
];

// 플랫폼 홈: 대회 목록. 각 대회는 자기 주소(/yonsei-19)에서 자기 로고·색으로 열린다.
export default async function PlatformHome() {
  const all = await listTournaments();
  return (
    <PlatformChrome>
      <div className="page-head">
        <h1>대회 목록</h1>
        <p>{PLATFORM.tagline}. 대회를 누르면 일정·결과, 조별 순위, 대진표, 득점 기록을 볼 수 있습니다.</p>
      </div>
      {all.length === 0 && <div className="card empty">아직 등록된 대회가 없습니다.</div>}
      {SECTIONS.map(({ status, title }) => {
        const list = all.filter((m) => m.status === status);
        if (list.length === 0) return null;
        return (
          <section key={status}>
            <div className="sec-head"><h2>{title}</h2></div>
            <ul className="t-list">
              {list.map((m) => (
                <li key={m.id}>
                  <Link href={`/${m.slug}`} className="t-row" style={{ borderLeftColor: m.branding.primary }}>
                    <span className="t-main">
                      <span className="t-name">{m.name}</span>
                      <span className="t-sub">{[m.organizer && `주최 ${m.organizer}`, m.venue].filter(Boolean).join(" · ")}</span>
                    </span>
                    <span className="t-date">{period(m)}</span>
                    <span className={`pill ${m.status === "종료" ? "done" : "live"}`}>{m.status === "진행" ? "진행 중" : m.status === "준비" ? "예정" : "종료"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </PlatformChrome>
  );
}
