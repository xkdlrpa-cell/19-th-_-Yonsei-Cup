"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export interface FormChip { id: string; result: "W" | "D" | "L"; opp: string; score: string; date: string; home: boolean; forfeit: boolean; pk: string | null }

const day = (d: string) => { const [, mo, da] = d.split("-").map(Number); return `${mo}/${da}`; };
const word = { W: "승", D: "무", L: "패" } as const;

// 순위표 '결과' 칸: 마우스를 올리거나(PC) 누르면(폰) 날짜·상대·스코어가 뜨고, 기록지로 갈 수 있다.
// 표 카드가 overflow: hidden이라 말풍선은 화면 기준(fixed)으로 띄운다.
export default function FormChips({ items, sheetBase }: { items: FormChip[]; sheetBase: string }) {
  const [open, setOpen] = useState<{ id: string; x: number; y: number; below: boolean } | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const hoverable = useRef(false);

  useEffect(() => {
    hoverable.current = window.matchMedia("(hover: hover)").matches;
    if (!open) return;
    const close = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(null); };
    const hide = () => setOpen(null);
    document.addEventListener("pointerdown", close);
    window.addEventListener("scroll", hide, { passive: true });
    window.addEventListener("resize", hide);
    return () => { document.removeEventListener("pointerdown", close); window.removeEventListener("scroll", hide); window.removeEventListener("resize", hide); };
  }, [open]);

  const show = (id: string, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    const below = r.top < 120;
    setOpen({ id, x: Math.min(Math.max(r.left + r.width / 2, 110), window.innerWidth - 110), y: below ? r.bottom + 8 : r.top - 8, below });
  };

  return (
    <span className="form" ref={root} onMouseLeave={() => hoverable.current && setOpen(null)}>
      {items.map((f) => {
        const on = open?.id === f.id;
        return (
          <span key={f.id} className="fchip">
            <button type="button" className={f.result} aria-expanded={on} aria-label={`${day(f.date)} ${f.opp} ${f.score} ${word[f.result]}`}
              onMouseEnter={(e) => hoverable.current && show(f.id, e.currentTarget)}
              onClick={(e) => (on && !hoverable.current ? setOpen(null) : show(f.id, e.currentTarget))}>
              {word[f.result]}
            </button>
            {on && open && (
              <span className={`ftip ${open.below ? "below" : ""}`} role="tooltip" style={{ left: open.x, top: open.y }}>
                <span className="ftip-meta">{day(f.date)} · {f.home ? "홈" : "원정"}{f.forfeit ? " · 몰수" : ""}</span>
                <span className="ftip-main">vs {f.opp} <b>{f.score}</b>{f.pk && <small> (PK {f.pk})</small>} <i className={f.result}>{word[f.result]}</i></span>
                <Link href={`${sheetBase}?match=${encodeURIComponent(f.id)}`} className="ftip-link">경기 기록 →</Link>
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}
