import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Nav from "../Nav";
import { getTournamentMeta, type TournamentMeta } from "@/lib/tournaments";
import { brandingStyle } from "@/lib/branding";
import { PLATFORM } from "@/lib/platform";

// 서버 함수를 DB(Supabase 서울)와 같은 서울 리전에서 돌린다. 미국 기본 리전이면 메뉴 이동마다 왕복이 길어진다.
export const preferredRegion = "icn1";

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
