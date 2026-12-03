import Link from "next/link";
import { listTournaments } from "@/lib/tournaments";
import { getTournament } from "@/lib/data";
import { PLATFORM } from "@/lib/platform";

export const revalidate = 300; // 소개 페이지. 숫자(운영 사례 경기·득점 수)만 5분마다 새로 센다

// 시작 페이지 = 라운드로그 소개 (보는 사람: 우리 대회에도 써 볼까 하는 운영진)
// 대회 목록은 /tournaments. 각 대회는 자기 주소(/yonsei-19)에서 자기 색으로 열린다.

const FEATURES = [
  { k: "01", t: "결과만 넣으면 순위가 계산됩니다", d: "승점, 동률 기준, 페어플레이 감점, 몰수 처리까지 대회 규정을 설정으로 넣습니다. 조별리그·토너먼트도, 풀리그·승강전도 같은 방식으로 계산합니다." },
  { k: "02", t: "고친 기록은 이력이 남습니다", d: "게시물은 한번 올리면 고치기 어렵지만, 여기서는 누락된 득점이나 도움을 바로 정정합니다. 누가 언제 무엇을 바꿨는지 기록되어 공식 기록으로 쓸 수 있습니다." },
  { k: "03", t: "대회마다 자기 주소와 디자인", d: "참가자에게는 자기 대회 링크 하나만 보냅니다. 대회 이름·색·톤은 대회마다 따로 정하고, 여러 리그를 운영하는 단체는 리그를 한 주소에 묶습니다." },
  { k: "04", t: "운영진만 고치고, 누구나 봅니다", d: "결과 입력과 정정은 대회별 운영진 계정만 할 수 있습니다. 관객은 로그인 없이 봅니다. 시즌 전 시연처럼 공개 전 대회는 지정한 계정에게만 보입니다." },
];

const STEPS = [
  { t: "규정 설정", d: "형식(조별+토너먼트 / 풀리그), 승점, 동률 기준을 대회 설정에 넣습니다." },
  { t: "결과 입력", d: "경기가 끝나면 스코어·득점자·카드를 입력합니다. 종이 기록지를 옮긴 표를 한 번에 가져올 수도 있습니다." },
  { t: "링크 공유", d: "순위표·득점 순위·팀 기록이 바로 바뀝니다. 참가자에게는 대회 링크만 공유하면 됩니다." },
];

export default async function Landing() {
  const listed = await listTournaments();
  const data = await Promise.all(listed.map((m) => getTournament(m.id)));
  const matches = data.reduce((n, t) => n + t.matches.filter((m) => m.homeScore !== null).length, 0);
  const goals = data.reduce((n, t) => n + t.goals.reduce((g, x) => g + x.goals, 0), 0);
  const teams = data.reduce((n, t) => n + t.teams.length, 0);

  return (
    <div className="landing">
      <header className="ld-head">
        <div className="ld-in">
          <Link href="/" className="ld-logo" aria-label={`${PLATFORM.name} 홈`}><span className="ld-mark" aria-hidden />{PLATFORM.name}</Link>
          <nav className="ld-nav" aria-label="소개 메뉴">
            <a href="#features">기능</a>
            <a href="#cases">운영 사례</a>
            <a href="#contact">도입 문의</a>
            <Link href="/admin" className="ld-login">운영진 로그인</Link>
          </nav>
        </div>
      </header>

      <section className="ld-hero">
        <div className="ld-in ld-hero-in">
          <div className="ld-copy">
            <div className="ld-eyebrow">아마추어 축구대회 기록 플랫폼</div>
            <h1>대회 기록을<br />공식 기록으로.</h1>
            <p>경기 결과를 넣으면 순위표·득점 순위·팀 기록이 바로 계산됩니다. 고친 기록은 이력이 남고, 참가자는 링크 하나로 언제든 확인합니다.</p>
            <div className="ld-cta">
              <a href="#cases" className="ld-btn primary">운영 사례 보기</a>
              <a href="#contact" className="ld-btn">도입 문의</a>
            </div>
          </div>
          {/* 제품 화면 예시 (실제 화면과 같은 구성, 팀 이름은 예시) */}
          <div className="ld-shot" aria-hidden>
            <div className="ld-shot-bar"><i /><i /><i /><span>roundlog / 2026-league / standings</span></div>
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
              <div className="ld-shot-match">
                <span>7R</span><b>블루 FC</b><strong>2 : 1</strong><b>그린 SC</b>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="ld-proof">
        <div className="ld-in ld-proof-in">
          <div><b>{teams}</b><span>참가 팀</span></div>
          <div><b>{matches}</b><span>기록된 경기</span></div>
          <div><b>{goals}</b><span>기록된 득점</span></div>
        </div>
      </section>

      <section id="features" className="ld-sec">
        <div className="ld-in">
          <h2>운영진이 하던 일을 줄입니다</h2>
          <p className="ld-lead">기록지를 다시 옮겨 적고, 순위를 손으로 계산하고, 틀린 기록을 고칠 길이 없던 문제를 한 곳에서 해결합니다.</p>
          <div className="ld-features">
            {FEATURES.map((f) => (
              <article key={f.k}><span>{f.k}</span><h3>{f.t}</h3><p>{f.d}</p></article>
            ))}
          </div>
        </div>
      </section>

      <section className="ld-sec alt">
        <div className="ld-in">
          <h2>이렇게 씁니다</h2>
          <ol className="ld-steps">
            {STEPS.map((s, i) => <li key={s.t}><em>{i + 1}</em><h3>{s.t}</h3><p>{s.d}</p></li>)}
          </ol>
        </div>
      </section>

      <section id="cases" className="ld-sec">
        <div className="ld-in">
          <h2>운영 사례</h2>
          <p className="ld-lead">실제 대회 결과로 운영한 화면입니다.</p>
          <div className="ld-cases">
            {listed.map((m, i) => (
              <Link key={m.id} href={`/${m.slug}`} className="ld-case" style={{ ["--c" as string]: m.branding.primary }}>
                <div className="ld-case-top"><span>{m.status === "종료" ? "대회 종료" : m.status === "진행" ? "진행 중" : "예정"}</span>{m.startDate?.slice(0, 4)}</div>
                <h3>{m.name}</h3>
                <p>{data[i].teams.length}팀 · {data[i].matches.length}경기{m.venue ? ` · ${m.venue}` : ""}</p>
                <span className="ld-case-go">화면 보기 →</span>
              </Link>
            ))}
          </div>
          <Link href="/tournaments" className="ld-more">공개 대회 전체 보기 →</Link>
        </div>
      </section>

      <section id="contact" className="ld-sec ld-contact">
        <div className="ld-in">
          <h2>우리 대회에도 써 보고 싶다면</h2>
          <p className="ld-lead">대회 규정과 지난 시즌 결과를 주시면, 그 대회 화면을 먼저 만들어 보여 드립니다.</p>
          {PLATFORM.contact
            ? <a className="ld-btn primary" href={PLATFORM.contact.includes("@") && !PLATFORM.contact.startsWith("http") ? `mailto:${PLATFORM.contact}` : PLATFORM.contact}>도입 문의하기</a>
            : <p className="ld-note">문의 창구를 준비하고 있습니다.</p>}
        </div>
      </section>

      <footer className="ld-foot">
        <div className="ld-in">
          <b>{PLATFORM.name}</b> <span>{PLATFORM.nameKo} · {PLATFORM.intro}</span>
          <div className="ld-foot-links"><Link href="/tournaments">대회 목록</Link><Link href="/admin">운영진</Link></div>
        </div>
      </footer>
    </div>
  );
}
