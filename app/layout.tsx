import type { Metadata, Viewport } from "next";
import { PLATFORM } from "@/lib/platform";
import "./globals.css";

export const metadata: Metadata = {
  title: PLATFORM.name,
  description: PLATFORM.tagline,
  robots: { index: false, follow: false }, // 비공개 시연 단계: 검색엔진 노출 차단
};
export const viewport: Viewport = { themeColor: "#1e293b" };

// 가장 바깥 틀. 대회 화면의 헤더·색은 app/[slug]/layout.tsx, 플랫폼 화면은 app/PlatformChrome.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
