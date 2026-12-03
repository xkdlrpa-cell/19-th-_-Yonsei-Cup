import Link from "next/link";
import { listTournaments } from "@/lib/tournaments";
import { getTournament } from "@/lib/data";
import { PLATFORM } from "@/lib/platform";
import { stageLabel } from "@/lib/league";
import { computeGroupStandings } from "@/lib/standings";

export const revalidate = 300; // 소개 페이지. 운영 사례 숫자만 5분마다 새로 센다

// 시작 페이지 = 라운드로그 소개 (보는 사람: 우리 대회에도 써 볼까 하는 운영진)
// 톤: 대회 화면의 어두운 색(바탕 #070d1a, 카드 #0f1828, 파랑 #7aa2ff)을 이어 써서 같은 사이트로 보이게.
// 문구 원칙: 실제로 되는 것만 쓴다. 연세배는 대회가 끝난 뒤 실제 기록지로 구축한 사례라 '실시간 운영'처럼 쓰지 않는다.
// 첫 화면 표는 예시가 아니라 공개 사례 대회의 실제 순위표. 대회 목록은 /tournaments.

const Icon = ({ d, size = 24 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d={d} />
  </svg>
);

const I = {
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  history: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 3",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4",
  mail: "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6",
  phone: "M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z",
};

const FEATURES = [
  { t: "결과를 넣으면 순위가 계산됩니다", d: "승점, 동률 기준(득실차·다득점·페어플레이), 몰수 처리를 대회 설정으로 넣습니다. 승자승처럼 대회마다 세부 규정이 다른 기준은 운영진이 순서를 지정합니다.", icon: I.list },
  { t: "정정해도 변경 내역이 남습니다", d: "빠진 득점이나 잘못 적힌 이름을 바로 고칩니다. 누가 언제 무엇을 바꿨는지 운영진 화면에서 확인할 수 있습니다.", icon: I.history },
  { t: "운영진만 고치고, 누구나 봅니다", d: "입력과 정정은 그 대회 운영진 계정만 합니다. 참가자와 관객은 로그인 없이 대회 링크로 봅니다. 대회마다 주소와 색을 따로 둡니다.", icon: I.shield },
];

const FLOW = [
  { t: "규정 설정", d: "대회 형식, 승점, 동률 기준" },
  { t: "결과 입력", d: "경기 후 스코어·득점자·카드" },
  { t: "자동 계산", d: "순위표, 득점 순위, 팀 기록" },
  { t: "링크 공유", d: "참가자는 링크로 확인" },
];

const GUIDE = [
  { t: "비용", d: "첫 시즌은 시범 운영으로 진행하고, 조건은 대회와 협의합니다." },
  { t: "기존 기록 이전", d: "지난 시즌 결과와 기록지(워드·엑셀·사진)를 보내 주시면 Roundlog 쪽에서 옮겨 넣습니다." },
  { t: "운영 주체", d: "대학생 개발자 1인이 개발하고 운영하는 서비스입니다. 문의와 요청은 아래 메일·전화로 받습니다." },
  { t: "데이터 공개 범위", d: "선수 이름 등 무엇을 공개할지는 대회 운영진이 정합니다. 공개 전 대회는 비공개로 둘 수 있습니다." },
  { t: "오입력·문제 대응", d: "잘못 입력된 기록은 운영진이 바로 정정하고 변경 내역이 남습니다. 사이트 문제는 메일·전화로 알려 주시면 확인합니다." },
];

export default async function Landing() {
  const listed = await listTournaments();
  const data = await Promise.all(listed.map((m) => getTournament(m.id)));
  const played = (i: number) => data[i].matches.filter((m) => m.homeScore !== null);
  const lastMatch = (i: number) => played(i).sort((a, b) => a.date.localeCompare(b.date)).at(-1) ?? null;
  const { phone, contact } = PLATFORM;
  const mail = contact && contact.includes("@") && !contact.startsWith("http") ? contact : null;

  // 첫 화면에 보여 줄 실제 사례: 공개 대회 중 기록된 경기가 가장 많은 대회
  const fi = data.length ? data.map((_, i) => i).sort((a, b) => played(b).length - played(a).length)[0] : -1;
  const feat = fi >= 0 ? { meta: listed[fi], t: data[fi] } : null;
  const featGroups = feat ? Object.entries(computeGroupStandings(feat.t.teams, feat.t.matches, feat.t.manualOrder, feat.meta.rules)).sort(([a], [b]) => a.localeCompare(b)) : [];
  const [featGroup, featRows] = featGroups[0] ?? ["", []];
  const featLast = fi >= 0 ? lastMatch(fi) : null;
  const featGoals = feat ? feat.t.goals.reduce((g, x) => g + x.goals, 0) : 0;

  return (
    <div className="landing">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&display=swap" />
      <header className="ld-head">
        <div className="ld-in">
          <Link href="/" className="ld-logo" aria-label={`${PLATFORM.name} 홈`}><span className="ld-mark" aria-hidden />{PLATFORM.name}</Link>
          <nav className="ld-nav" aria-label="소개 메뉴">
            <a href="#features" className="ld-link">기능</a>
            <a href="#cases" className="ld-link">운영 사례</a>
            <a href="#guide" className="ld-link">도입 안내</a>
            <Link href="/admin" className="ld-link">운영진 로그인</Link>
            <a href="#contact" className="ld-ask">문의하기</a>
          </nav>
        </div>
      </header>

      <section className="ld-hero">
        <div className="ld-in ld-hero-in">
          <div className="ld-copy">
            <div className="ld-tag"><i aria-hidden />아마추어 축구대회 기록 플랫폼</div>
            <h1>경기 결과부터 순위까지,<br />한곳에서.</h1>
            <p>운영진이 경기 결과를 입력하면 순위표·득점 순위·팀 기록이 설정한 대회 규정대로 계산됩니다. 참가자는 대회 링크 하나로 확인합니다.</p>
            <div className="ld-cta">
              <a href="#cases" className="ld-btn primary">운영 사례 보기</a>
              <a href="#guide" className="ld-btn">도입 안내</a>
            </div>
          </div>
          {feat && featRows.length > 0 && (
            <Link href={`/${feat.meta.slug}/standings`} className="ld-shot" aria-label={`${feat.meta.name} 순위표 보기`}>
              <div className="ld-shot-bar"><i /><i /><i /><span>/{feat.meta.slug}/standings</span></div>
              <div className="ld-shot-body">
                <div className="ld-shot-title">{feat.meta.rules.format === "league" ? "리그 순위" : `${featGroup}조 순위`}</div>
                <table>
                  <thead><tr><th>#</th><th>팀</th><th>경기</th><th>득실</th><th>승점</th></tr></thead>
                  <tbody>
                    {featRows.slice(0, 4).map((r) => (
                      <tr key={r.team} className={`r${r.rank}`}>
                        <td>{r.rank}</td><td>{r.team}</td><td>{r.played}</td><td>{r.gd > 0 ? `+${r.gd}` : r.gd}</td><td>{r.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {featLast && (
                  <div className="ld-shot-match"><span>{stageLabel(featLast)}</span><b>{featLast.home}</b><strong>{featLast.homeScore} : {featLast.awayScore}</strong><b>{featLast.away}</b></div>
                )}
              </div>
              <div className="ld-shot-cap">실제 화면 · {feat.meta.name}</div>
            </Link>
          )}
        </div>
      </section>

      {feat && (
        <section className="ld-src" aria-label="운영 사례 요약">
          <div className="ld-in">
            <Link href={`/${feat.meta.slug}`} className="ld-src-line">
              <b>{feat.meta.startDate?.slice(0, 4)} {feat.meta.name}</b>
              <span>{feat.t.teams.length}팀 참가</span>
              <span>{played(fi).length}경기 기록</span>
              <span>{featGoals}골 기록</span>
              <em>대회 화면 보기 →</em>
            </Link>
          </div>
        </section>
      )}

      <section id="features" className="ld-sec">
        <div className="ld-in">
          <div className="ld-label">기능</div>
          <h2>결과는 한 번 입력하고, 순위는 자동으로.</h2>
          <p className="ld-lead">경기 결과를 입력하면 순위표와 개인 기록이 반영됩니다. 워드 기록을 다시 정리하고 순위를 직접 계산하는 일을 줄일 수 있습니다.</p>
          <div className="ld-cols">
            {FEATURES.map((f) => (
              <article key={f.t} className="ld-card">
                <span className="ld-card-ic"><Icon d={f.icon} /></span>
                <h3>{f.t}</h3>
                <p>{f.d}</p>
              </article>
            ))}
          </div>
          <p className="ld-verify"><b>검증 범위</b> 조별리그·토너먼트는 제19회 연세배 39경기로, 풀리그·승강전·몰수는 다른 대학 연맹의 2026 시즌 4개 리그 결과를 다시 계산해 공개된 최종 순위표와 순위·승점·득실이 모두 일치하는지 확인했습니다. 대회 당일 실시간 운영 경험은 아직 없습니다.</p>
          <ol className="ld-flow" aria-label="사용 흐름">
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

      <section id="cases" className="ld-sec alt">
        <div className="ld-in">
          <div className="ld-label">운영 사례</div>
          <h2>실제 대회 기록으로 만든 화면</h2>
          <p className="ld-lead">대회가 끝난 뒤 실제 경기 기록지를 옮겨 구축했습니다. 득점·카드·순위를 모두 기록지 기준으로 맞췄습니다.</p>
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
                    <span className="ld-case-kind">{m.status === "종료" ? "대회 종료 후 기록 구축" : m.status === "진행" ? "진행 중" : "예정"}</span>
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

      <section id="guide" className="ld-sec">
        <div className="ld-in">
          <div className="ld-label">도입 안내</div>
          <h2>도입 전에 확인할 것</h2>
          <dl className="ld-guide">
            {GUIDE.map((g) => (
              <div key={g.t}><dt>{g.t}</dt><dd>{g.d}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section id="contact" className="ld-contact">
        <div className="ld-in">
          <div className="ld-contact-box">
            <div>
              <div className="ld-label">문의</div>
              <h2>우리 대회에도 써 보고 싶다면</h2>
              <p>대회 규정과 지난 시즌 결과를 보내 주시면, 그 대회 화면을 먼저 만들어 보여 드립니다.</p>
            </div>
            <div className="ld-contact-ways">
              {mail && <a href={`mailto:${mail}`} className="ld-way primary"><Icon d={I.mail} size={20} /><span>{mail}</span></a>}
              {phone && <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} className="ld-way"><Icon d={I.phone} size={20} /><span>{phone}</span></a>}
              {contact && !mail && <a href={contact} className="ld-way primary"><span>문의하기</span></a>}
              {!contact && !phone && <p className="ld-note">문의 창구를 준비하고 있습니다.</p>}
            </div>
          </div>
        </div>
      </section>

      <footer className="ld-foot">
        <div className="ld-in">
          <div className="ld-foot-bottom">
            <span><b>{PLATFORM.name}</b> · {PLATFORM.intro}</span>
            <span className="ld-foot-links"><Link href="/tournaments">대회 목록</Link><Link href="/admin">운영진</Link><span>© {new Date().getFullYear()}</span></span>
          </div>
        </div>
      </footer>
    </div>
  );
}
