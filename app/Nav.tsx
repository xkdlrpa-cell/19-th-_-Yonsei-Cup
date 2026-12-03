"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

// 대회 안의 메뉴. 주소는 모두 /<대회 주소 이름>/... 아래에 있다
const linksOf = (base: string) => [
  { href: base, label: "홈" },
  { href: `${base}/schedule`, label: "일정·결과" },
  { href: `${base}/standings`, label: "조별 순위" },
  { href: `${base}/bracket`, label: "대진표" },
  { href: `${base}/records`, label: "기록" },
];

export default function Nav({ slug }: { slug: string }) {
  const path = usePathname();
  const base = `/${slug}`;
  const isOn = (href: string) => (href === base ? path === base : path.startsWith(href));
  return (
    <nav className="tabs" aria-label="주 메뉴">
      {linksOf(base).map((l) => {
        const on = isOn(l.href);
        // prefetch: 메뉴 화면을 통째로 미리 받아 두어 누르면 바로 바뀌게 한다
        return <Link key={l.href} href={l.href} prefetch className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{l.label}</Link>;
      })}
    </nav>
  );
}
