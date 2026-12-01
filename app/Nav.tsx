"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const LINKS = [
  { href: "/", label: "홈" },
  { href: "/#schedule", label: "일정·결과" },
  { href: "/standings", label: "조별 순위" },
  { href: "/bracket", label: "대진표" },
  { href: "/scorers", label: "득점 기록" },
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

export default function Nav() {
  const path = usePathname();
  const inSchedule = useInSchedule(path === "/");
  const isOn = (href: string) => {
    if (href === "/#schedule") return path === "/" && inSchedule;
    if (href === "/") return path === "/" && !inSchedule;
    return path.startsWith(href);
  };
  return (
    <nav className="tabs" aria-label="주 메뉴">
      {LINKS.map((l) => {
        const on = isOn(l.href);
        return <Link key={l.href} href={l.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined}>{l.label}</Link>;
      })}
    </nav>
  );
}
