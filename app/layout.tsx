import type { Metadata, Viewport } from "next";
import { PLATFORM } from "@/lib/platform";
import "./globals.css";

export const metadata: Metadata = {
  title: PLATFORM.name,
  description: PLATFORM.intro,
  robots: { index: false, follow: false }, // 비공개 시연 단계: 검색엔진 노출 차단
  // 카톡·문자로 링크를 보낼 때 뜨는 미리보기 카드. 그림은 app/opengraph-image.png (대회 주소에도 같이 쓰인다)
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://roundlog-kr.vercel.app"),
  openGraph: { type: "website", locale: "ko_KR", siteName: PLATFORM.name, title: `${PLATFORM.name} | 아마추어 축구대회 기록 플랫폼`, description: "경기 결과를 입력하면 순위와 선수 기록까지 자동으로. 연세배에서 시작한 대회 운영·기록 플랫폼" },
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
