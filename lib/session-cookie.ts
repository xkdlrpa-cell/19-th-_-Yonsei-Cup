// 로그인 상태를 서버 화면에도 알리는 쿠키.
// 운영진·열람자 로그인은 브라우저(Supabase)에서 하고, 그 접속 토큰을 이 쿠키에 담아 두면
// 서버가 비공개 대회를 그린 때 그 계정 권한으로 DB를 읽는다 (lib/access.ts). 쓰기 권한·열람 범위는 여전히 DB 권한(RLS)이 정한다.
import type { Session } from "@supabase/supabase-js";

export const SESSION_COOKIE = "rl_at";

// 브라우저에서만 부른다
export function syncSessionCookie(session: Session | null) {
  if (typeof document === "undefined") return;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  if (!session) {
    document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    return;
  }
  const maxAge = session.expires_at ? Math.max(60, session.expires_at - Math.floor(Date.now() / 1000)) : 3600;
  document.cookie = `${SESSION_COOKIE}=${session.access_token}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
}

export function readSessionCookie(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]*)`));
  return m && m[1] ? m[1] : null;
}
