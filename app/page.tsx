import Link from "next/link";
import { listTournaments } from "@/lib/tournaments";
import { getTournament } from "@/lib/data";
import { PLATFORM } from "@/lib/platform";
import { stageLabel } from "@/lib/league";

export const revalidate = 300; // 소개 페이지. 운영 사례 숫자만 5분마다 새로 센다

// 시작 페이지 = 라운드로그 소개 (보는 사람: 우리 대회에도 써 볼까 하는 운영진)
// 톤: 글꼴 하나, 강조색 하나(잉크), 흰색·옅은 회색 섹션을 번갈아, 글자 위주. 대회 목록은 /tournaments.

// 선 아이콘 (48px, 선 굵기 2, 한 색)
const Icon = ({ d }: { d: string }) => (
  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const FEATURES = [
  {
    t: "결과만 넣으면 순위까지",
    d: "승점, 동률 기준, 몰수 처리 같은 대회 규정을 설정해 두면 순위표·득점 순위·팀 기록이 바로 계산됩니다. 조별리그와 토너먼트, 풀리그와 승강전 모두 됩니다.",
    icon: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  },
  {
    t: "고친 기록은 이력으로",
    d: "빠진 득점이나 잘못 적힌 이름을 바로 정정합니다. 누가 언제 무엇을 바꿨는지 남기 때문에 대회의 공식 기록으로 쓸 수 있습니다.",
    icon: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3",
  },
  {
    t: "운영진만 고치고, 누구나 봅니다",
    d: "입력과 정정은 그 대회 운영진 계정만 합니다. 참가자와 관객은 로그인 없이 대회 링크로 봅니다. 대회마다 주소와 색을 따로 둡니다.",
    icon: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  },
];

const FLOW = [
  { t: "규정 설정", d: "대회 형식, 승점, 동률 기준" },
  { t: "결과 입력", d: "스코어, 득점자, 카드" },
  { t: "자동 계산", d: "순위표, 득점 순위, 팀 기록" },
  { t: "링크 공유", d: "참가자는 링크로 확인" },
];

export default async function Landing() {
  const listed = await listTournaments();
  const data = await Promise.all(listed.map((m) => getTournament(m.id)));
  const played = (i: number) => data[i].matches.filter((m) => m.homeScore !== null);
  const matches = data.reduce((n, _, i) => n + played(i).length, 0);
  const goals = data.reduce((n, t) => n + t.goals.reduce((g, x) => g + x.goals, 0), 0);
  // 카드 미리보기: 그 대회의 마지막 경기 (결승이면 결승)
  const lastMatch = (i: number) => {
    const ms = played(i);
    return ms.sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;
  };
  const phone = PLATFORM.phone;

  return (
    <div className="landing">
      <header className="ld-head">
        <div className="ld-in">
          <Link href="/" className="ld-logo" aria-label={`${PLATFORM.name} 홈`}>{PLATFORM.name}</Link>
          <nav className="ld-nav" aria-label="소개 메뉴">
            <a href="#features" className="ld-link">기능</a>
            <a href="#flow" className="ld-link">사용 흐름</a>
            <a href="#cases" className="ld-link">운영 사례</a>
            <Link href="/admin" className="ld-link">운영진 로그인</Link>
            <a href="#contact" className="ld-ask">문의하기</a>
          </nav>
        </div>
      </header>

      <section className="ld-hero">
        <div className="ld-in">
          <h1>대회 기록을 공식 기록으로.</h1>
          <p>경기 결과를 넣으면 순위표와 기록이 바로 만들어집니다.</p>
          <a href="#cases" className="ld-btn">운영 사례 보기</a>
        </div>
      </section>

      <section id="features" className="ld-sec gray">
        <div className="ld-in">
          <h2>운영진의 일을 줄입니다</h2>
          <p className="ld-lead">기록지를 다시 옮겨 적고, 순위를 손으로 계산하고, 틀린 기록을 고칠 길이 없던 일을 한곳에서 끝냅니다.</p>
          <div className="ld-cols">
            {FEATURES.map((f) => (
              <article key={f.t}>
                <Icon d={f.icon} />
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="flow" className="ld-sec ld-flow-sec">
        <div className="ld-in">
          <h2>사용 흐름</h2>
          <p className="ld-lead">대회 전에 한 번 설정하고, 경기가 끝날 때마다 결과만 넣습니다.</p>
          <ol className="ld-flow">
            {FLOW.map((s, i) => (
              <li key={s.t}>
                <span className="ld-flow-n">{String(i + 1).padStart(2, "0")}</span>
                <b>{s.t}</b>
                <span className="ld-flow-d">{s.d}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="cases" className="ld-sec gray">
        <div className="ld-in">
          <h2>운영 사례</h2>
          <p className="ld-lead">실제 대회 결과로 만든 화면입니다. 지금까지 {matches}경기, {goals}골을 기록했습니다.</p>
          <div className="ld-cases">
            {listed.map((m, i) => {
              const last = lastMatch(i);
              return (
                <Link key={m.id} href={`/${m.slug}`} className="ld-case" style={{ ["--c" as string]: m.branding.primary }}>
                  <div className="ld-case-pic" aria-hidden>
                    {last ? (
                      <div className="ld-case-match">
                        <span>{stageLabel(last)}</span>
                        <div><b>{last.home}</b><strong>{last.homeScore} : {last.awayScore}</strong><b>{last.away}</b></div>
                      </div>
                    ) : <div className="ld-case-match"><span>경기 전</span></div>}
                  </div>
                  <div className="ld-case-body">
                    <h3>{m.name}</h3>
                    <p>{m.startDate?.slice(0, 4)} · {data[i].teams.length}팀 · {data[i].matches.length}경기</p>
                  </div>
                </Link>
              );
            })}
            <Link href="/tournaments" className="ld-case more">
              <span>공개 대회 전체 보기</span>
              <i aria-hidden>→</i>
            </Link>
          </div>
        </div>
      </section>

      <footer id="contact" className="ld-foot">
        <div className="ld-in">
          <div className="ld-foot-main">
            <div>
              <b className="ld-foot-logo">{PLATFORM.name}</b>
              <p>{PLATFORM.intro}</p>
            </div>
            <div className="ld-foot-ask">
              <b>도입 문의</b>
              <p>대회 규정과 지난 시즌 결과를 주시면, 그 대회 화면을 먼저 만들어 보여 드립니다.</p>
              {phone
                ? <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} className="ld-phone">{phone}</a>
                : <p className="ld-note">문의 창구를 준비하고 있습니다.</p>}
              {PLATFORM.contact && (
                <a className="ld-mail" href={PLATFORM.contact.includes("@") && !PLATFORM.contact.startsWith("http") ? `mailto:${PLATFORM.contact}` : PLATFORM.contact}>{PLATFORM.contact}</a>
              )}
            </div>
          </div>
          <div className="ld-foot-bottom">
            <span>© {new Date().getFullYear()} {PLATFORM.name}</span>
            <span className="ld-foot-links"><Link href="/tournaments">대회 목록</Link><Link href="/admin">운영진</Link></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
