import Link from "next/link";
import { PLATFORM } from "@/lib/platform";

// 플랫폼 화면(대회 목록, 운영진) 공통 머리·바닥. 특정 주최 단체 색을 쓰지 않는 무채색 톤.
export default function PlatformChrome({ children }: { children: React.ReactNode }) {
  return (
    <div className="platform">
      <header className="site-head">
        <div className="bar">
          <Link href="/" className="brand" aria-label={`${PLATFORM.name} 홈`}>
            <span className="brand-text">
              <span className="event">{PLATFORM.name}</span>
            </span>
          </Link>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site-foot">
        <div className="foot-in">
          <div>
            <b>{PLATFORM.name}</b>
            <div>{PLATFORM.tagline}</div>
            <div className="foot-sub"><Link href="/admin">운영진</Link></div>
          </div>
        </div>
      </footer>
    </div>
  );
}
