"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "홈" },
  { href: "/#schedule", label: "일정·결과" },
  { href: "/standings", label: "조별 순위" },
  { href: "/bracket", label: "대진표" },
  { href: "/scorers", label: "득점 기록" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="주 메뉴">
      {LINKS.map((l) => {
        const on = l.href === "/" ? path === "/" : !l.href.startsWith("/#") && path.startsWith(l.href);
        return <Link key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{l.label}</Link>;
      })}
    </nav>
  );
}
