import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Nav from "../Nav";
import { getTournamentMeta, listTournaments, type TournamentMeta } from "@/lib/tournaments";
import { brandingStyle } from "@/lib/branding";
import { PLATFORM } from "@/lib/platform";

// 서버 함수 리전(서울 icn1)은 vercel.json의 regions로 정한다. Next 16에서 preferredRegion은 더 이상 쓰이지 않아 미국(iad1)에서 돌고 있었다.

// 공개 대회 화면을 배포할 때 미리 만들어 둔다 (없는 주소는 처음 열 때 만들고 보관)
export async function generateStaticParams() {
  return (await listTournaments()).map((m) => ({ slug: m.slug }));
}

type Props = { children: React.ReactNode; params: Promise<{ slug: string }> };

// 헤더 큰 글씨: "제19회 연세배"처럼 짧게. 시리즈·회차가 없으면 대회명 그대로.
const shortName = (m: TournamentMeta) => (m.series ? `${m.edition ? `제${m.edition}회 ` : ""}${m.series}` : m.name);

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const meta = await getTournamentMeta((await params).slug);
  if (!meta) return {};
  const by = meta.branding.organizerLabel || PLATFORM.name;
  return {
    title: `${meta.name} | ${by}`,
    description: `${meta.organizer ? `${meta.organizer} 주최 ` : ""}${meta.name} 경기 일정·결과·순위표`,
    icons: meta.branding.favicon ? { icon: meta.branding.favicon } : undefined,
  };
}

export default async function TournamentLayout({ children, params }: Props) {
  const { slug } = await params;
  const meta = await getTournamentMeta(slug);
  if (!meta) notFound();
  const b = meta.branding;
  return (
    <div className="tournament" style={brandingStyle(b)}>
      <header className="site-head">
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
