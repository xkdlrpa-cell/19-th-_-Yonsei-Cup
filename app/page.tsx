import Link from "next/link";
import localFont from "next/font/local";
import LandingAnchors from "./LandingAnchors";
import { listTournaments } from "@/lib/tournaments";
import { getTournament } from "@/lib/data";
import { PLATFORM } from "@/lib/platform";
import { stageLabel } from "@/lib/league";
import "./landing.css";
import LandingReveal from "./LandingReveal";

export const revalidate = 300; // 소개 페이지. 사례 숫자만 5분마다 새로 센다

// 시작 페이지 = 라운드로그 소개 (보는 사람: 우리 대회에도 써 볼까 하는 운영진)
// 2026-12-05 개편(비프로 실측 참고, GPT 검수 '수정 후 착수' 반영):
//  - 운영진 입력 → 자동 반영 → 참가자 확인 순서로 실제 화면을 보여 준다. 아이콘 카드·01~04 흐름 카드는 뺐다.
//  - 캡처는 public/landing. 읽히도록 필요한 부분만 잘라 쓴다(화면이 크게 바뀌면 다시 찍는다).
//  - 문구 원칙: 실제로 되는 것만 쓴다. 연세배는 대회가 끝난 뒤 기록지로 구축한 사례라 '실시간 운영'처럼 쓰지 않는다.
//  - 글꼴: 한글 Spoqa Han Sans Neo, 큰 숫자·점수만 Barlow Condensed (둘 다 OFL, app/fonts). 이 페이지에만 쓴다.

const sans = localFont({
  src: [
    { path: "./fonts/SpoqaHanSansNeo-Regular.woff2", weight: "400" },
    { path: "./fonts/SpoqaHanSansNeo-Bold.woff2", weight: "700" },
  ],
  variable: "--lp-sans",
  display: "swap",
  fallback: ["-apple-system", "Apple SD Gothic Neo", "Malgun Gothic", "sans-serif"],
});
const num = localFont({
  src: [
    { path: "./fonts/barlow-condensed-latin-600-normal.woff2", weight: "600" },
    { path: "./fonts/barlow-condensed-latin-700-normal.woff2", weight: "700" },
  ],
  variable: "--lp-num",
  display: "swap",
  fallback: ["Arial Narrow", "sans-serif"],
});

const Shot = ({ src, w, h, alt, className }: { src: string; w: number; h: number; alt: string; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={src} width={w} height={h} alt={alt} loading="lazy" className={className} />
);

const INPUT_STEPS = [
  { src: "/landing/input-score.webp", h: 950, t: "스코어", d: "기록지의 최종 스코어부터 넣습니다." },
  { src: "/landing/input-goals.webp", h: 1040, t: "득점·경고", d: "득점자와 시간, 경고·퇴장을 기록지 순서대로 넣습니다." },
  { src: "/landing/input-review.webp", h: 1120, t: "대조·확정", d: "종이 기록지와 한 번 더 맞춰 보고 확정합니다." },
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

  // 화면 캡처가 연세배 화면이라, 연세배가 공개돼 있을 때만 캡처와 그 숫자를 보여 준다(캡처와 숫자가 같은 대회여야 함)
  const CAPTURED = "yonsei-19";
  const ci = listed.findIndex((m) => m.slug === CAPTURED);
  const feat = ci >= 0 ? { meta: listed[ci], t: data[ci] } : null;
  const featGoals = feat ? feat.t.matches.filter((m) => m.homeScore !== null && !m.forfeit).reduce((g, m) => g + (m.homeScore ?? 0) + (m.awayScore ?? 0), 0) : 0; // 몰수 3:0·승부차기 제외 실제 득점
  const slug = feat?.meta.slug ?? CAPTURED;

  return (
    <div className={`lp ${sans.variable} ${num.variable}`}>
      <LandingAnchors />
      <header className="lp-head">
        <div className="lp-in">
          <Link href="/" className="lp-logo" aria-label={`${PLATFORM.name} 홈`}>{PLATFORM.name}</Link>
          <nav className="lp-nav" aria-label="소개 메뉴">
            <a href="#features">기능</a>
            <a href="#cases">적용 사례</a>
            <a href="#guide">도입 안내</a>
            <a href="#contact" className="lp-ask">문의하기</a>
          </nav>
        </div>
      </header>

      <section className="lp-hero">
        <div className="lp-in">
          <div className="lp-copy">
            <p className="lp-eb">아마추어 축구대회 기록 플랫폼</p>
            <h1>경기 결과를 입력하면, 순위와 선수 기록까지 자동으로.</h1>
            <p>운영진이 스코어와 득점자를 기록하면 대회 규정에 따라 순위표와 개인 기록이 바뀝니다. 조별리그 뒤 토너먼트로 이어지는 대회는 진출 팀도 대진표에 자동으로 들어갑니다. 참가자는 링크 하나로 확인합니다.</p>
            <div className="lp-cta">
              <Link href={feat ? `/${slug}` : "/tournaments"} className="lp-btn primary">실제 대회 보기</Link>
              <a href="#features" className="lp-btn">운영 기능 살펴보기</a>
            </div>
          </div>
          {feat && (
            <figure className="lp-shot">
              <Link href={`/${slug}/records`} className="lp-pc" aria-label={`${feat.meta.name} 기록 화면 보기`}>
                <Shot src="/landing/records-pc.webp" w={1600} h={938} alt={`${feat.meta.name} 기록 화면`} />
              </Link>
              <Link href={`/${slug}/standings`} className="lp-phone" aria-label={`${feat.meta.name} 조별 순위 화면 보기`}>
                <Shot src="/landing/standings-mo.webp" w={600} h={1128} alt={`${feat.meta.name} 모바일 조별 순위 화면`} />
              </Link>
              <figcaption>실제 화면 · {feat.meta.name} (대회 종료 후 화면)</figcaption>
            </figure>
          )}
        </div>
      </section>

      {feat && (
        <section className="lp-stats" aria-label="적용 사례 숫자">
          <div className="lp-in">
            <dl>
              <div><dt>참가팀</dt><dd>{feat.t.teams.length}</dd></div>
              <div><dt>경기</dt><dd>{feat.t.matches.length}</dd></div>
              <div><dt>골</dt><dd>{featGoals}</dd></div>
            </dl>
            <Link href={`/${slug}`} className="lp-stats-note">
              {feat.meta.startDate?.slice(0, 4)} {feat.meta.name} 기준 · 대회 종료 후 기록 구축<br />골은 경기 스코어 합(몰수·승부차기 제외) <em>대회 화면 보기 →</em>
            </Link>
          </div>
        </section>
      )}

      {feat && (
        <section id="features" className="lp-sec">
          <div className="lp-in">
            <p className="lp-k">운영진 화면</p>
            <h2>결과는 한 번 입력하고, 순위는 자동으로.</h2>
            <p className="lp-lead">운영진은 휴대폰에서 종이 기록지 순서대로 입력합니다. 확정하면 순위표와 개인 기록에 반영됩니다. 워드 기록을 다시 정리하고 순위를 직접 계산하는 일을 줄일 수 있습니다.</p>
            <ol className="lp-steps">
              {INPUT_STEPS.map((s) => (
                <li key={s.t}>
                  <div className="lp-phonecap"><Shot src={s.src} w={780} h={s.h} alt={`결과 입력 화면: ${s.t}`} /></div>
                  <b>{s.t}</b>
                  <span>{s.d}</span>
                </li>
              ))}
            </ol>
            <figure className="lp-result">
              <figcaption><b>확정하면</b> 조별 순위표의 승점·득실이 다시 계산됩니다.</figcaption>
              <Link href={`/${slug}/standings`}><Shot src="/landing/view-standings.webp" w={1376} h={432} alt="조별 순위표 A조" /></Link>
            </figure>
            <p className="lp-note">입력 화면은 실제 운영진 화면에 {feat.meta.name} 결승 기록을 불러온 모습입니다.</p>
          </div>
        </section>
      )}

      {feat && (
        <section className="lp-sec lp-dark">
          <div className="lp-in">
            <p className="lp-k">참가자 화면</p>
            <h2>참가자는 링크 하나로 확인합니다</h2>
            <p className="lp-lead">로그인 없이 대회 주소로 들어와 대진표, 팀별 경기 결과, 선수 기록을 봅니다.</p>
            <div className="lp-views">
              <figure className="wide">
                <Link href={`/${slug}/bracket`}><Shot src="/landing/view-bracket.webp" w={2120} h={1040} alt="대진표 1위부" /></Link>
                <figcaption>대진표 · 조별리그 순위대로 토너먼트 자리가 채워집니다</figcaption>
              </figure>
              <figure>
                <Link href={`/${slug}/team/${encodeURIComponent("FC연세 Y")}`}><Shot src="/landing/view-team.webp" w={1152} h={680} alt="팀 페이지 경기 결과" /></Link>
                <figcaption>팀 페이지 · 한 팀의 전 경기 결과</figcaption>
              </figure>
              <figure>
                <Link href={`/${slug}/team/${encodeURIComponent("FC연세 Y")}`}><Shot src="/landing/view-players.webp" w={1152} h={870} alt="팀 페이지 선수 기록" /></Link>
                <figcaption>선수 기록 · 기록지에 적힌 득점·경고가 모입니다</figcaption>
              </figure>
            </div>
            <p className="lp-verify"><b>검증 범위</b>조별리그·토너먼트는 제19회 연세배 39경기로, 풀리그·승강전·몰수는 다른 대학 연맹의 2026 시즌 4개 리그 결과를 다시 계산해 공개된 최종 순위표와 순위·승점·득실이 모두 일치하는지 확인했습니다. 대회 당일 실시간 운영 경험은 아직 없습니다.</p>
          </div>
        </section>
      )}

      <section id="correction" className="lp-sec">
        <div className="lp-in lp-corr">
          <div>
            <p className="lp-k">정정과 권한</p>
            <h2>기록을 고쳐도 근거가 남습니다</h2>
            <dl className="lp-rows">
              <div><dt>정정 사유</dt><dd>확정된 경기를 고칠 때 사유(기록 누락·오입력·기록지 대조·기타)를 고르고, 운영진만 보는 메모를 남길 수 있습니다.</dd></div>
              <div><dt>변경 이력</dt><dd>실제로 바뀐 항목만 변경 전후 값과 함께 정정 이력에 남습니다.</dd></div>
              <div><dt>공개 표시</dt><dd>공개 화면에는 경기 카드에 ‘정정됨’과 날짜가, 경기 기록지에 정정 기록이 표시됩니다. 대회 설정으로 끌 수 있습니다.</dd></div>
              <div><dt>권한</dt><dd>입력과 정정은 그 대회 운영진 계정만 합니다. 참가자와 관객은 로그인 없이 봅니다.</dd></div>
            </dl>
          </div>
          {feat && (
            <figure className="lp-phonecap lp-corr-shot">
              <Shot src="/landing/input-correction.webp" w={780} h={820} alt="결과 입력 화면의 정정 사유 선택" />
            </figure>
          )}
        </div>
      </section>

      <section id="cases" className="lp-sec lp-gray">
        <div className="lp-in">
          <p className="lp-k">실제 대회 데이터 적용 사례</p>
          <h2>지난 대회 기록으로 만든 화면</h2>
          <p className="lp-lead">대회가 끝난 뒤 실제 경기 기록지를 옮겨 구축했습니다. 득점·카드·순위를 모두 기록지 기준으로 맞췄습니다. 대회 당일 운영에 쓴 사례는 아직 없습니다.</p>
          <LandingReveal
            src="/landing/photos/case-wide.webp"
            alt="제19회 연세배 아마추어 축구대회 경기 장면"
            title="39경기, 159골. 실제 대회 기록을 Roundlog에 담았습니다."
            sub="제19회 연세배 아마추어 축구대회 · 2026년 11월 · 대회 종료 후 기록 구축"
          />
          <div className="lp-cases">
            {listed.map((m, i) => {
              const last = lastMatch(i);
              return (
                <Link key={m.id} href={`/${m.slug}`} className="lp-case">
                  <div className="lp-case-score">
                    {last ? (
                      <>
                        <span>{stageLabel(last)} · {last.date.replaceAll("-", ".")}</span>
                        <div><b>{last.home}</b><strong>{last.homeScore}:{last.awayScore}</strong><b>{last.away}</b></div>
                      </>
                    ) : <span>경기 전</span>}
                  </div>
                  <div className="lp-case-body">
                    <em>{m.status === "종료" ? "대회 종료 후 기록 구축" : m.status === "진행" ? "진행 중" : "예정"}</em>
                    <h3>{m.name}</h3>
                    <p className="lp-meta">{m.startDate?.slice(0, 4)} · {data[i].teams.length}팀 · {data[i].matches.length}경기</p>
                    <span className="lp-go">대회 화면 보기 →</span>
                  </div>
                </Link>
              );
            })}
          </div>
          <Link href="/tournaments" className="lp-all">공개 대회 전체 보기 →</Link>
        </div>
      </section>

      <section id="guide" className="lp-sec">
        <div className="lp-in">
          <p className="lp-k">도입 안내</p>
          <h2>도입 전에 확인할 것</h2>
          <dl className="lp-guide">
            {GUIDE.map((g) => (
              <div key={g.t}><dt>{g.t}</dt><dd>{g.d}</dd></div>
            ))}
          </dl>
        </div>
      </section>

      <section id="contact" className="lp-contact">
        <div className="lp-in">
          <div>
            <p className="lp-k">문의</p>
            <h2>우리 대회에도 써 보고 싶다면</h2>
            <p>대회 규정과 지난 시즌 결과를 보내 주시면, 그 대회 화면을 먼저 만들어 보여 드립니다.</p>
          </div>
          <div className="lp-ways">
            {mail && <a href={`mailto:${mail}`} className="lp-way primary">{mail}</a>}
            {phone && <a href={`tel:${phone.replace(/[^0-9+]/g, "")}`} className="lp-way">{phone}</a>}
            {contact && !mail && <a href={contact} className="lp-way primary">문의하기</a>}
            {!contact && !phone && <p className="lp-none">문의 창구를 준비하고 있습니다.</p>}
          </div>
        </div>
      </section>

      <footer className="lp-foot">
        <div className="lp-in">
          <span><b>{PLATFORM.name}</b> · {PLATFORM.intro}</span>
          <span className="lp-foot-links"><Link href="/tournaments">대회 목록</Link><span>© {new Date().getFullYear()}</span></span>
        </div>
      </footer>
    </div>
  );
}
