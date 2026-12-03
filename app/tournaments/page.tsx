import Link from "next/link";
import PlatformChrome from "../PlatformChrome";
import { listTournaments, type TournamentMeta, type TournamentStatus } from "@/lib/tournaments";
import { PLATFORM } from "@/lib/platform";

export const dynamic = "force-dynamic";

// 레퍼런스 실측(2026-12-02): 한 줄 = 대회 하나 (PlayHQ 시즌 행), 열 이름이 있는 표 (KFA 대회 일정),
// 상태 알약 필터 (K리그 대회 탭·PlayHQ 상태 토글), 연한 바탕 + 진한 글자 상태 배지 (PlayHQ)
const FILTERS: { key: string; label: string; status: TournamentStatus | null }[] = [
  { key: "all", label: "전체", status: null },
  { key: "live", label: "진행 중", status: "진행" },
  { key: "upcoming", label: "예정", status: "준비" },
  { key: "done", label: "종료", status: "종료" },
];
const BADGE: Record<TournamentStatus, { cls: string; label: string }> = {
  진행: { cls: "live", label: "진행 중" },
  준비: { cls: "upcoming", label: "예정" },
  종료: { cls: "done", label: "종료" },
};
// 진행 중 → 예정 → 종료, 같은 상태 안에서는 최근 대회 먼저
const RANK: Record<TournamentStatus, number> = { 진행: 0, 준비: 1, 종료: 2 };

const dot = (d: string) => `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)}`;
const period = (m: TournamentMeta) =>
  m.startDate ? `${dot(m.startDate)}${m.endDate ? ` – ${m.endDate.slice(0, 4) === m.startDate.slice(0, 4) ? m.endDate.slice(5).replace("-", ".") : dot(m.endDate)}` : ""}` : "일정 미정";
const year = (m: TournamentMeta) => m.startDate?.slice(0, 4) ?? "일정 미정";

// 로고가 없으면 대회 이름 첫 글자 ("제12회 총장배…" → 총, "2027 서울…" → 서)
const initial = (m: TournamentMeta) => (m.series ?? m.name.replace(/^(제\s*\d+\s*회|\d{4})\s*/, "")).slice(0, 1);

function Emblem({ m }: { m: TournamentMeta }) {
  return (
    <span className="t-emblem" style={{ background: m.branding.primary }} aria-hidden>
      {m.branding.logo ? <img src={m.branding.logo} alt="" /> : initial(m)}
    </span>
  );
}

// 플랫폼 홈: 대회 목록. 각 대회는 자기 주소(/yonsei-19)에서 자기 로고·색으로 열린다.
export default async function PlatformHome({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const filter = FILTERS.find((f) => f.key === status) ?? FILTERS[0];
  const all = await listTournaments();
  const shown = all
    .filter((m) => !filter.status || m.status === filter.status)
    .sort((a, b) => RANK[a.status] - RANK[b.status] || (b.startDate ?? "").localeCompare(a.startDate ?? ""));
  const years = [...new Set(shown.map(year))];

  return (
    <PlatformChrome>
      <div className="list-head">
        <div>
          <h1>대회</h1>
          <p className="muted">{PLATFORM.tagline}</p>
        </div>
        <nav className="pills" aria-label="대회 상태">
          {FILTERS.map((f) => (
            <Link key={f.key} href={f.key === "all" ? "/tournaments" : `/tournaments?status=${f.key}`} className={f === filter ? "on" : ""} aria-current={f === filter ? "true" : undefined}>
              {f.label}
              <span className="count">{f.status ? all.filter((m) => m.status === f.status).length : all.length}</span>
            </Link>
          ))}
        </nav>
      </div>

      {shown.length === 0 && <div className="t-empty">{filter.status ? `${filter.label}인 대회가 없습니다.` : "아직 등록된 대회가 없습니다."}</div>}

      {years.map((y) => (
        <section key={y} className="t-year">
          <h2>{y === "일정 미정" ? y : `${y}년`}</h2>
          <table className="t-table">
            <colgroup><col /><col className="c-date" /><col className="c-venue" /><col className="c-state" /><col className="c-go" /></colgroup>
            <thead>
              <tr><th scope="col">대회</th><th scope="col">기간</th><th scope="col">장소</th><th scope="col">상태</th><th scope="col"><span className="sr">바로가기</span></th></tr>
            </thead>
            <tbody>
              {shown.filter((m) => year(m) === y).map((m) => (
                <tr key={m.id}>
                  <td className="t-name-cell">
                    <Link href={`/${m.slug}`} className="t-link">
                      <Emblem m={m} />
                      <span>
                        <span className="t-name">{m.name}</span>
                        {m.organizer && <span className="t-org">주최 {m.organizer}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="t-date">{period(m)}</td>
                  <td className="t-venue">{m.venue ?? "-"}</td>
                  <td><span className={`badge ${BADGE[m.status].cls}`}>{BADGE[m.status].label}</span></td>
                  <td className="t-go"><Link href={`/${m.slug}`} className="go" style={{ ["--c" as string]: m.branding.primary }} tabIndex={-1} aria-hidden>보기</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </PlatformChrome>
  );
}
