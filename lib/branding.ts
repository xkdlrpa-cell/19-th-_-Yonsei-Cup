import type { CSSProperties } from "react";

// 대회별 브랜딩. 화면 배치는 모든 대회가 같고, 로고·색·주최 표기만 바뀐다.
export interface Branding {
  primary: string; // 헤더·히어로 배경. 흰 글씨가 올라가므로 어두운 색이어야 한다
  secondary: string; // 주색보다 조금 밝은 색 (히어로 그라데이션). 안 정하면 주색을 12% 밝힌 색
  accent: string; // 우승·결승 강조색
  logo: string | null; // 어두운 배경 위에 올릴 로고 (없으면 글자 로고)
  favicon: string | null;
  organizerLabel: string; // 헤더 위 작은 글씨. "FC YONSEI"
  footerNote: string | null; // 푸터 주최 설명
  source: string | null; // 결과 출처
  style: "standard" | "matchday"; // 화면 톤. matchday = 검정 바탕 경기 띠·굵은 영문 제목·1~3위 금은동 (스포츠 게시물 톤)
  kicker: string | null; // 히어로 위 영문 한 줄 (matchday). 예: "2026 SUPREME LEAGUE"
}

export const DEFAULT_BRANDING: Branding = {
  primary: "#1e293b", secondary: "#334155", accent: "#c8a24a", logo: null, favicon: null, organizerLabel: "", footerNote: null, source: null, style: "standard", kicker: null,
};

const HEX = /^#[0-9a-fA-F]{6}$/;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

/* eslint-disable @typescript-eslint/no-explicit-any */
export function parseBranding(raw: any, organizer: string | null): Branding {
  const b = raw && typeof raw === "object" ? raw : {};
  const primary = HEX.test(b.primary) && contrastRatio(b.primary, "#ffffff") >= 4.5 ? b.primary : DEFAULT_BRANDING.primary;
  return {
    primary,
    secondary: HEX.test(b.secondary) && primary === b.primary ? b.secondary : lighten(primary, 0.12),
    accent: HEX.test(b.accent) ? b.accent : DEFAULT_BRANDING.accent,
    logo: str(b.logo), favicon: str(b.favicon),
    organizerLabel: str(b.organizerLabel) ?? organizer ?? "",
    footerNote: str(b.footerNote) ?? (organizer ? `주최 ${organizer}` : null),
    source: str(b.source),
    style: b.style === "matchday" ? "matchday" : "standard",
    kicker: str(b.kicker),
  };
}

const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
function luminance(hex: string) {
  const [r, g, b] = [0, 1, 2].map((i) => {
    const c = channel(hex, i) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
// WCAG 대비. 흰 글씨가 읽히려면 4.5 이상. 이보다 밝은 주색은 받지 않고 기본색으로 바꾼다.
export function contrastRatio(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

// 주색을 조금 밝힌 색 (헤더 그라데이션·보조 배경용)
export function lighten(hex: string, amount: number) {
  const c = [0, 1, 2].map((i) => Math.round(channel(hex, i) + (255 - channel(hex, i)) * amount));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

// 대회 화면 감싸는 요소에 넣을 CSS 변수
export const brandingStyle = (b: Branding) => ({ "--navy": b.primary, "--navy-2": b.secondary, "--gold": b.accent }) as CSSProperties;
