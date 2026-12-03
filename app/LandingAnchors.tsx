"use client";
import { useEffect } from "react";

// 소개 페이지 안쪽 이동(#features, #guide 등)이 주소에 남지 않게 한다.
// 주소에 #guide가 남으면 그 주소를 복사·공유했을 때 첫 화면이 아니라 도입 안내부터 열린다.
export default function LandingAnchors() {
  useEffect(() => {
    if (location.hash) {
      history.replaceState(null, "", location.pathname + location.search);
      window.scrollTo(0, 0);
    }
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.("a[href^='#']") as HTMLAnchorElement | null;
      if (!a) return;
      const el = document.getElementById(a.getAttribute("href")!.slice(1));
      if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);
  return null;
}
