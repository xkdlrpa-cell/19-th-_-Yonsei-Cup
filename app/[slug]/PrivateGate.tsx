"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getBrowserClient, supabaseConfigured } from "@/lib/supabase";
import { readSessionCookie, syncSessionCookie } from "@/lib/session-cookie";

// 공개가 아닌 대회(또는 없는 주소)를 열었을 때. 열람 권한을 받은 계정으로 로그인하면 그 대회가 보인다.
// 어떤 주소가 실제로 있는지는 알려 주지 않는다 (비공개 대회 이름이 새지 않게)
export default function PrivateGate({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [account, setAccount] = useState<string | null>(null);

  // 이미 로그인해 있는데 서버가 못 알아본 경우(쿠키 토큰 만료 등): 새 토큰으로 쿠키를 맞추고 한 번만 다시 그린다
  useEffect(() => {
    if (!supabaseConfigured()) return;
    const sb = getBrowserClient();
    sb.auth.getSession().then(({ data }) => {
      const s = data.session;
      setAccount(s?.user.email ?? null);
      if (s && readSessionCookie() !== s.access_token) {
        syncSessionCookie(s);
        router.refresh();
      }
    });
  }, [router]);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { data, error } = await getBrowserClient().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) { setMsg("이메일 또는 비밀번호가 맞지 않습니다."); return; }
    syncSessionCookie(data.session);
    setAccount(data.user?.email ?? null);
    router.refresh();
  }

  async function logout() {
    await getBrowserClient().auth.signOut();
    syncSessionCookie(null);
    setAccount(null);
    router.refresh();
  }

  return (
    <section className="gate">
      <div className="gate-box">
        <div className="gate-lock" aria-hidden>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        </div>
        <h1>비공개 대회입니다</h1>
        {account && signedIn ? (
          <>
            <p><b>{account}</b> 계정에는 이 주소를 볼 권한이 없거나, 없는 주소입니다. 대회 운영진에게 열람 권한을 요청하세요.</p>
            <button type="button" className="gate-btn ghost" onClick={logout}>다른 계정으로 로그인</button>
          </>
        ) : (
          <>
            <p>공개 전인 대회이거나 없는 주소입니다. 열람 권한을 받은 계정이 있으면 로그인하세요.</p>
            {supabaseConfigured() ? (
              <form onSubmit={login} className="gate-form">
                <label>이메일<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
                <label>비밀번호<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
                {msg && <p className="gate-msg" role="alert">{msg}</p>}
                <button type="submit" className="gate-btn" disabled={busy}>{busy ? "확인 중…" : "로그인"}</button>
              </form>
            ) : <p className="gate-msg">이 환경에서는 로그인을 쓸 수 없습니다.</p>}
          </>
        )}
      </div>
    </section>
  );
}
