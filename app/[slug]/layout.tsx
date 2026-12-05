import type { Metadata } from "next";
import Link from "next/link";
import Nav from "../Nav";
import type { TournamentMeta } from "@/lib/tournaments";
import { brandingStyle } from "@/lib/branding";
import { PLATFORM } from "@/lib/platform";
import type { CollectionPage } from "@/lib/collections";
import { hasSessionCookie, resolveCollection, resolveCollectionOf, resolveTournament } from "@/lib/access";
import PrivateGate from "./PrivateGate";

// 서버 함수 리전(서울 icn1)은 vercel.json의 regions로 정한다. Next 16에서 preferredRegion은 더 이상 쓰이지 않아 미국(iad1)에서 돌고 있었다.

// 대회 화면은 요청마다 그린다(비공개 대회 권한 확인). 공개 대회 데이터는 서버 보관본을 쓰므로 DB를 매번 읽지는 않는다

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

// 헤더 큰 글씨: "제19회 연세배"처럼 짧게. 시리즈·회차가 없으면 대회명 그대로.
const shortName = (m: TournamentMeta) => (m.series ? `${m.edition ? `제${m.edition}회 ` : ""}${m.series}` : m.name);

// 하위 주소에서 openGraph를 다시 쓰면 그림이 빠지므로 공통 그림을 명시한다 (app/opengraph-image.png)
const OG_IMAGE = [{ url: "/opengraph-image.png", width: 1200, height: 630 }];

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const slug = (await params).slug;
  const meta = (await resolveTournament(slug))?.meta;
  if (!meta) {
    const col = (await resolveCollection(slug))?.page;
    if (!col) return { title: `비공개 대회 | ${PLATFORM.name}`, openGraph: { title: `비공개 대회 | ${PLATFORM.name}`, description: "열람 계정으로 로그인해야 볼 수 있는 대회입니다." } };
    const t = `${col.collection.name} | ${PLATFORM.name}`;
    const d = col.collection.description ?? undefined;
    return { title: t, description: d, openGraph: { title: t, description: d, images: OG_IMAGE } };
  }
  const by = meta.branding.organizerLabel || PLATFORM.name;
  const title = `${meta.name} | ${by}`;
  const description = `${meta.organizer ? `${meta.organizer} 주최 ` : ""}${meta.name} 경기 일정·결과·순위표`;
  return {
    title,
    description,
    openGraph: { title, description, images: OG_IMAGE }, // 카톡 미리보기에 대회 이름이 뜨게 (그림은 플랫폼 공통)
    twitter: { card: "summary_large_image" },
    icons: meta.branding.favicon ? { icon: meta.branding.favicon } : undefined,
  };
}

export default async function TournamentLayout({ children, params }: Props) {
  const { slug } = await params;
  const r = await resolveTournament(slug);
  if (!r) {
    const col = await resolveCollection(slug);
    // 공개 대회도 묶음도 아니면: 비공개 대회 로그인 안내 (없는 주소와 구분하지 않는다)
    if (!col) return <GateChrome signedIn={await hasSessionCookie()} />;
    return <CollectionChrome page={col.page}>{children}</CollectionChrome>;
  }
  const meta = r.meta;
  const b = meta.branding;
  const family = await resolveCollectionOf(r);
  return (
    <div className={`tournament${b.style === "matchday" ? " theme-matchday" : " theme-dark"}`} style={brandingStyle(b)}>
      {/* matchday 톤의 영문 제목용 넓은 굵은 글꼴. 이 톤의 대회에서만 받는다 */}
      {b.style === "matchday" && <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@112..125,700..900&display=swap" />}
      <header className="site-head">
        <PlatformBar />
        {family && (
          <nav className="family" aria-label={`${family.collection.name} 리그`}>
            <Link href={`/${family.collection.slug}`} className="family-home">{family.collection.name}</Link>
            <span className="family-list">
              {family.members.map((m) => (
                <Link key={m.id} href={`/${m.slug}`} className={m.id === meta.id ? "on" : ""} aria-current={m.id === meta.id ? "page" : undefined} style={{ ["--c" as string]: m.branding.primary }}>{m.short ?? m.name}</Link>
              ))}
            </span>
          </nav>
        )}
        <div className="bar">
          <Link href={`/${meta.slug}`} className="brand" aria-label={`${meta.name} 홈`}>
            {b.logo ? <img src={b.logo} alt={`${meta.organizer ?? meta.name} 로고`} className="mark" /> : <span className="mark text-mark" aria-hidden>{(meta.series ?? meta.name).slice(0, 1)}</span>}
            <span className="brand-text">
              {b.organizerLabel && <span className="org">{b.organizerLabel}</span>}
              <span className="event">{shortName(meta)}</span>
            </span>
          </Link>
        </div>
        <Nav slug={meta.slug} league={meta.rules.format === "league"} />
      </header>
      <main>{children}</main>
      <footer className="site-foot">
        <div className="foot-in">
          {b.logo && <img src={b.logo} alt="" className="mark" />}
          <div>
            <b>{meta.name.replace(/^제\d+회\s*/, "")}</b>
            {b.footerNote && <div>{b.footerNote}</div>}
            <div className="foot-sub">
              {b.source && <>결과 출처: {b.source} · </>}
              <Link href="/">{PLATFORM.name}</Link> · <Link href={`/${meta.slug}/admin`}>운영진</Link>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

// 묶음 주소(/<묶음>)의 머리·바닥. 묶음 색과 톤을 쓰고, 리그 메뉴는 첫 화면의 카드로 대신한다
function CollectionChrome({ page, children }: { page: CollectionPage; children: React.ReactNode }) {
  const c = page.collection;
  const b = c.branding;
  return (
    <div className={`tournament collection${b.style === "matchday" ? " theme-matchday" : ""}`} style={brandingStyle(b)}>
      {b.style === "matchday" && <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@112..125,700..900&display=swap" />}
      <header className="site-head">
        <PlatformBar />
        <div className="bar">
          <Link href={`/${c.slug}`} className="brand" aria-label={`${c.name} 홈`}>
            <span className="mark text-mark" aria-hidden>{c.name.replace(/^\d{4}\s*/, "").slice(0, 1)}</span>
            <span className="brand-text"><span className="event">{c.name}</span></span>
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site-foot">
        <div className="foot-in">
          <div>
            <b>{c.name}</b>
            {b.footerNote && <div>{b.footerNote}</div>}
            <div className="foot-sub">{b.source && <>결과 출처: {b.source} · </>}<Link href="/">{PLATFORM.name}</Link></div>
          </div>
        </div>
      </footer>
    </div>
  );
}

// 모든 대회·묶음 화면 맨 위: 왼쪽 Roundlog(소개 페이지로), 오른쪽 대회 목록
function PlatformBar() {
  return (
    <div className="rl-bar">
      <div className="rl-bar-in">
        <Link href="/" className="rl-home" aria-label={`${PLATFORM.name} 소개 페이지로`}><span className="ld-mark" aria-hidden />{PLATFORM.name}</Link>
        <Link href="/tournaments" className="rl-right">대회 목록</Link>
      </div>
    </div>
  );
}

// 비공개 대회(또는 없는 주소)를 열었을 때의 화면: 플랫폼 띠 + 로그인 안내
function GateChrome({ signedIn }: { signedIn: boolean }) {
  return (
    <div className="tournament theme-dark">
      <header className="site-head"><PlatformBar /></header>
      <main><PrivateGate signedIn={signedIn} /></main>
    </div>
  );
}
