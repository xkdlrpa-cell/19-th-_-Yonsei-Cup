import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "연세배 아마추어 축구대회",
  description: "FC연세 주최 연세배 경기 일정·결과·순위표",
  robots: { index: false, follow: false }, // 비공개 시연 단계: 검색엔진 노출 차단
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="top">
          <Link href="/" className="brand">제19회 연세배</Link>
          <nav>
            <Link href="/">홈</Link>
            <Link href="/#schedule">일정·결과</Link>
            <Link href="/standings">조별 순위</Link>
            <Link href="/bracket">대진표</Link>
            <Link href="/scorers">득점 기록</Link>
          </nav>
        </header>
        <main>{children}</main>
        <footer>FC연세 · 결과 출처: FC연세 인스타그램 게시물·경기 기록지 · <Link href="/admin">운영진</Link></footer>
      </body>
    </html>
  );
}
