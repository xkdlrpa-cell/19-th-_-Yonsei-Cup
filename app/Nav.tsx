"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// 대회 안의 메뉴. 주소는 모두 /<대회 주소 이름>/... 아래에 있다
const linksOf = (base: string, league: boolean) => league
  ? [
      { href: base, label: "홈" },
      { href: `${base}#schedule`, label: "라운드별 결과" },
      { href: `${base}/standings`, label: "순위" },
      { href: `${base}/records`, label: "기록" },
    ]
  : [
      { href: base, label: "홈" },
      { href: `${base}#schedule`, label: "일정·결과" },
      { href: `${base}/standings`, label: "조별 순위" },
      { href: `${base}/bracket`, label: "대진표" },
      { href: `${base}/records`, label: "기록" },
    ];

// 홈 안의 '전체 일정·결과' 구역이 화면 위쪽에 닿았는지 (주소의 #schedule 또는 스크롤 위치로 판단)
function useInSchedule(active: boolean) {
  const [inside, setInside] = useState(false);
  useEffect(() => {
    if (!active) { setInside(false); return; }
    const update = () => {
      const el = document.getElementById("schedule");
      const head = document.querySelector(".site-head")?.getBoundingClientRect().height ?? 0;
      setInside(!!el && el.getBoundingClientRect().top <= head + 40);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("hashchange", update);
    return () => { window.removeEventListener("scroll", update); window.removeEventListener("hashchange", update); };
  }, [active]);
  return inside;
}

export default function Nav({ slug, league = false }: { slug: string; league?: boolean }) {
  const path = usePathname();
  const base = `/${slug}`;
  const atHome = path === base;
  const inSchedule = useInSchedule(atHome);
  const isOn = (href: string) => {
    if (href === `${base}#schedule`) return atHome && inSchedule;
    if (href === base) return atHome && !inSchedule;
    return path.startsWith(href);
  };
  return (
    <nav className="tabs" aria-label="주 메뉴">
      {linksOf(base, league).map((l) => {
        const on = isOn(l.href);
        return <Link key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{l.label}</Link>;
      })}
    </nav>
  );
}
