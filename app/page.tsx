import Link from "next/link";
import { listTournaments } from "@/lib/tournaments";
import { getTournament } from "@/lib/data";
import { PLATFORM } from "@/lib/platform";
import { stageLabel } from "@/lib/league";

export const revalidate = 300; // 소개 페이지. 운영 사례 숫자만 5분마다 새로 센다

// 시작 페이지 = 라운드로그 소개 (보는 사람: 우리 대회에도 써 볼까 하는 운영진)
// 톤: 대회 화면의 어두운 색(바탕 #070d1a, 카드 #0f1828, 파랑 #7aa2ff)을 그대로 이어 써서
// 소개 → 대회 화면으로 들어가도 같은 사이트로 보이게. 숫자·라벨은 고정폭 글꼴로 '데이터' 느낌.
// 대회 목록은 /tournaments.

const Icon = ({ d, size = 24 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const I = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8",
  calendar: "M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6zM16 2v4M8 2v4M3 10h18",
  target: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 18a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
};

const FEATURES = [
  { t: "결과만 넣으면 순위까지", d: "승점, 동률 기준, 몰수 처리 같은 대회 규정을 설정해 두면 순위표·득점 순위·팀 기록이 바로 계산됩니다. 조별리그와 토너먼트, 풀리그와 승강전 모두 됩니다.", icon: I.list },
  { t: "고친 기록은 이력으로", d: "빠진 득점이나 잘못 적힌 이름을 바로 정정합니다. 누가 언제 무엇을 바꿨는지 남기 때문에 대회의 공식 기록으로 쓸 수 있습니다.", icon: I.history },
  { t: "운영진만 고치고, 누구나 봅니다", d: "입력과 정정은 그 대회 운영진 계정만 합니다. 참가자와 관객은 로그인 없이 대회 링크로 봅니다. 대회마다 주소와 색을 따로 둡니다.", icon: I.shield },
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
  const teams = data.reduce((n, t) => n + t.teams.length, 0);
  const lastMatch = (i: number) => played(i).sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;
  const phone = PLATFORM.phone;

  const STATS = [
    { n: teams, l: "참가 팀", icon: I.users, c: "#7aa2ff" },
    { n: matches, l: "기록된 경기", icon: I.calendar, c: "#c4a5ff" },
    { n: goals, l: "기록된 골", icon: I.target, c: "#e0bf6b" },
  ];

  return (
    <div className="landing">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&display=swap" />
      <header className="ld-head">
        <div className="ld-in">
          <Link href="/" className="ld-logo" aria-label={`${PLATFORM.name} 홈`}><span className="ld-mark" aria-hidden />{PLATFORM.name}</Link>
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
        <div className="ld-in ld-hero-in">
          <div className="ld-copy">
            <div className="ld-tag"><i aria-hidden />아마추어 축구대회 기록 플랫폼</div>
            <h1>대회 기록을<br />공식 기록으로.</h1>
            <p>경기 결과를 넣으면 순위표·득점 순위·팀 기록이 바로 계산됩니다. 고친 기록은 이력이 남고, 참가자는 링크 하나로 확인합니다.</p>
            <div className="ld-cta">
              <a href="#cases" className="ld-btn primary">운영 사례 보기</a>
              <a href="#contact" className="ld-btn">도입 문의</a>
            </div>
          </div>
          {/* 제품 화면 예시 (실제 순위표와 같은 구성, 팀 이름은 예시) */}
          <div className="ld-shot" aria-hidden>
            <div className="ld-shot-bar"><i /><i /><i /><span>roundlog / league / standings</span></div>
            <div className="ld-shot-body">
              <div className="ld-shot-title">리그 순위</div>
              <table>
                <thead><tr><th>#</th><th>팀</th><th>경기</th><th>득실</th><th>승점</th></tr></thead>
                <tbody>
                  {[["1", "블루 FC", "7", "+16", "18"], ["2", "레드 유나이티드", "7", "+6", "17"], ["3", "그린 SC", "7", "+4", "12"], ["4", "화이트 FC", "7", "+1", "12"], ["5", "블랙 시티", "7", "-3", "7"]].map((r) => (
                    <tr key={r[0]} className={`r${r[0]}`}>{r.map((c, i) => <td key={i}>{c}</td>)}</tr>
                  ))}
                </tbody>
              </table>
              <div className="ld-shot-match"><span>7R</span><b>블루 FC</b><strong>2 : 1</strong><b>그린 SC</b></div>
            </div>
          </div>
        </div>
      </section>

      <section className="ld-stats-sec" aria-label="기록 현황">
        <div className="ld-in">
          <div className="ld-stats">
            {STATS.map((s) => (
              <div key={s.l} className="ld-stat" style={{ ["--ic" as string]: s.c }}>
                <span className="ld-stat-ic"><Icon d={s.icon} size={20} /></span>
                <div><b>{s.n.toLocaleString("ko-KR")}</b><span>{s.l}</span></div>
              </div>
            ))}
          </div>
          <p className="ld-stats-note">공개 대회 기준</p>
        </div>
      </section>

      <section id="features" className="ld-sec">
        <div className="ld-in">
          <div className="ld-label">FEATURES</div>
          <h2>운영진의 일을 줄입니다</h2>
          <p className="ld-lead">기록지를 다시 옮겨 적고, 순위를 손으로 계산하고, 틀린 기록을 고칠 길이 없던 일을 한곳에서 끝냅니다.</p>
          <div className="ld-cols">
            {FEATURES.map((f) => (
              <article key={f.t} className="ld-card">
                <span className="ld-card-ic"><Icon d={f.icon} /></span>
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="flow" className="ld-sec alt">
        <div className="ld-in">
          <div className="ld-label">WORKFLOW</div>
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

      <section id="cases" className="ld-sec">
        <div className="ld-in">
          <div className="ld-label">CASES</div>
          <h2>운영 사례</h2>
          <p className="ld-lead">실제 대회 결과로 만든 화면입니다.</p>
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
              <b className="ld-foot-logo"><span className="ld-mark" aria-hidden />{PLATFORM.name}</b>
              <p>{PLATFORM.intro}</p>
            </div>
            <div className="ld-foot-ask">
              <div className="ld-label">CONTACT</div>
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
