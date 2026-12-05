"use client";
import { useEffect, useRef } from "react";

// 적용 사례 사진: 스크롤 고정 없이, 화면에 들어오는 동안 콘텐츠 폭에서 화면 폭으로 짧게 넓어지고 문구가 나타난다.
// 폰·동작 줄이기 설정에서는 처음부터 다 펼친 상태로 보여준다.
export default function LandingReveal({ src, alt, title, sub }: { src: string; alt: string; title: string; sub: string }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const still = matchMedia("(max-width: 860px), (prefers-reduced-motion: reduce)");
    let raf = 0;
    const set = () => {
      raf = 0;
      if (still.matches) { el.style.setProperty("--p", "1"); return; }
      const r = el.getBoundingClientRect();
      // 사진 윗변이 화면 아래에서 들어와 화면 위쪽 30% 지점에 닿을 때 꽉 찬다 (섹션 제목과 사진 전체가 한 화면에 보이는 위치)
      const p = Math.min(1, Math.max(0, (innerHeight - r.top) / (innerHeight * 0.7)));
      el.style.setProperty("--p", p.toFixed(3));
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(set); };
    set();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    still.addEventListener("change", on);
    return () => { removeEventListener("scroll", on); removeEventListener("resize", on); still.removeEventListener("change", on); cancelAnimationFrame(raf); };
  }, []);
  return (
    <figure ref={box} className="lp-reveal">
      <div className="lp-reveal-frame">
        <img src={src} alt={alt} loading="lazy" />
        <figcaption><b>{title}</b><span>{sub}</span></figcaption>
      </div>
    </figure>
  );
}
