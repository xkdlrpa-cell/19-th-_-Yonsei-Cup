import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Nav from "./Nav";
import "./globals.css";

export const metadata: Metadata = {
  title: "제19회 연세배 아마추어 축구대회 | FC YONSEI",
  description: "연세대학교 중앙 축구동아리 FC연세가 주최하는 연세배 경기 일정·결과·순위표",
  robots: { index: false, follow: false }, // 비공개 시연 단계: 검색엔진 노출 차단
  icons: { icon: "/fc-yonsei-mark-black.png" },
};
export const viewport: Viewport = { themeColor: "#0b1d3f" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="site-head">
          <div className="bar">
            <Link href="/" className="brand" aria-label="연세배 홈">
              <img src="/fc-yonsei-mark-white.png" alt="FC연세 로고" className="mark" />
              <span className="brand-text">
                <span className="org">FC YONSEI</span>
                <span className="event">제19회 연세배</span>
              </span>
            </Link>
          </div>
          <Nav />
        </header>
        <main>{children}</main>
        <footer className="site-foot">
          <div className="foot-in">
            <img src="/fc-yonsei-mark-white.png" alt="" className="mark" />
            <div>
              <b>연세배 아마추어 축구대회</b>
              <div>주최 FC연세 (연세대학교 중앙 축구동아리)</div>
              <div className="foot-sub">결과 출처: FC연세 공식 인스타그램 게시물·경기 기록지 · <Link href="/admin">운영진</Link></div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
