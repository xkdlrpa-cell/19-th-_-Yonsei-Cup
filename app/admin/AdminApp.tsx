"use client";

// 운영진 화면: 로그인 → 경기 선택 → 결과·득점자·카드 입력/정정.
// 쓰기 권한은 화면이 아니라 DB 권한(RLS)이 막는다. 대회별 운영진(tournament_admins)은 자기 대회만,
// 플랫폼 관리자(admins)는 모든 대회를 고칠 수 있다. 이 화면은 입력을 편하게 할 뿐이다.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { cardFromRow, getBrowserClient, goalFromRow, MATCH_COLUMNS, matchFromRow, supabaseConfigured } from "@/lib/supabase";
import { validateMatch } from "@/lib/validate";
import type { Card, Goal, Match } from "@/lib/types";
import { planSheetImport } from "@/lib/sheet-import";

type MyTournament = { id: string; slug: string; name: string; role: "platform" | "owner" | "editor" };

// initialTournament: 대회 주소(/yonsei-19/admin)로 들어오면 그 대회를 먼저 고른다
export default function AdminApp({ initialTournament }: { initialTournament?: string }) {
  if (!supabaseConfigured()) {
    return (
      <div className="card">
        아직 DB(Supabase)에 연결되지 않았습니다. 지금 공개 화면은 저장소 CSV를 보여주고 있어서 여기서 수정할 수 없습니다.
      </div>
    );
  }
  return <Admin sb={getBrowserClient()} initialTournament={initialTournament} />;
}

function Admin({ sb, initialTournament }: { sb: SupabaseClient; initialTournament?: string }) {
  const [session, setSession] = useState<Session | null>(null);
  const [mine, setMine] = useState<MyTournament[] | null>(null);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  useEffect(() => {
    if (!session) { setMine(null); return; }
    sb.rpc("my_tournaments").then(({ data }) => setMine((data as MyTournament[]) ?? []));
  }, [sb, session]);

  if (!session) return <Login sb={sb} />;
  return (
    <div className="admin">
      <p className="muted">
        {session.user.email} 로그인됨 · <button className="ghost" onClick={() => sb.auth.signOut()}>로그아웃</button>
      </p>
      {mine?.length === 0 && <div className="card err">이 계정은 어떤 대회의 운영진으로도 등록되어 있지 않아 수정할 수 없습니다.</div>}
      {mine && mine.length > 0 && initialTournament && !mine.some((t) => t.id === initialTournament) && (
        <div className="card err">이 계정은 이 대회의 운영진이 아닙니다. 아래에서 고칠 수 있는 대회를 고르세요.</div>
      )}
      {mine && mine.length > 0 && <Editor sb={sb} tournaments={mine} initial={mine.some((t) => t.id === initialTournament) ? initialTournament! : mine[0].id} />}
    </div>
  );
}

export function Login({ sb }: { sb: SupabaseClient }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  return (
    <form
      className="admin card"
      style={{ maxWidth: 360 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await sb.auth.signInWithPassword({ email, password });
        setErr(error ? "로그인 실패: 이메일 또는 비밀번호를 확인하세요." : "");
      }}
    >
      <h1>운영진 로그인</h1>
      <label>이메일</label>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <label>비밀번호</label>
      <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit" className="login-btn">로그인</button>
      {err && <p className="err">{err}</p>}
    </form>
  );
}

function Editor({ sb, tournaments, initial }: { sb: SupabaseClient; tournaments: MyTournament[]; initial: string }) {
  const [TOURNAMENT, setTournament] = useState(initial);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [onlyEmpty, setOnlyEmpty] = useState(false);
  const [mode, setMode] = useState<"match" | "import">("match");
  const load = useCallback(async () => {
    const [{ data, error }, editors] = await Promise.all([
      sb.from("matches").select(MATCH_COLUMNS as "*").eq("tournament_id", TOURNAMENT),
      sb.rpc("match_editors", { t: TOURNAMENT }),
    ]);
    if (error) throw error;
    const by = new Map(((editors.data ?? []) as { id: string; updated_by: string | null }[]).map((e) => [e.id, e.updated_by]));
    setMatches(data.map((r: any) => matchFromRow({ ...r, updated_by: by.get(r.id) ?? null })).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))));
  }, [sb, TOURNAMENT]);
  useEffect(() => { load(); }, [load]);
  // 저장한 뒤: 이 화면 목록을 다시 읽고, 공개 화면 캐시도 비운다 (실패해도 최대 60초 뒤엔 반영된다)
  const afterSave = useCallback(() => {
    load();
    sb.auth.getSession().then(({ data }) => {
      const token = data.session?.access_token;
      if (token) fetch("/api/revalidate", { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => {});
    });
  }, [load, sb]);

  const current = matches.find((m) => m.id === selected) ?? null;
  const slug = tournaments.find((t) => t.id === TOURNAMENT)?.slug;
  const tournamentSelect = (
    <>
      <label>대회</label>
      <select value={TOURNAMENT} onChange={(e) => { setTournament(e.target.value); setSelected(null); }}>
        {tournaments.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>
    </>
  );
  const tabs = (
    <div className="row" style={{ marginBottom: 12 }}>
      <button className={mode === "match" ? "" : "ghost"} onClick={() => setMode("match")}>경기별 입력</button>
      <button className={mode === "import" ? "" : "ghost"} onClick={() => setMode("import")}>기록지 CSV 가져오기</button>
      {slug && <a className="ghost-link" href={`/${slug}/admin/input`}>휴대폰 입력 화면 →</a>}
    </div>
  );
  if (mode === "import") {
    return (
      <div>
        {tabs}
        <div style={{ maxWidth: 320 }}>{tournamentSelect}</div>
        <SheetImport key={TOURNAMENT} sb={sb} tournament={TOURNAMENT} matches={matches} onDone={afterSave} />
      </div>
    );
  }
  return (
    <>
    {tabs}
    <div className={`cols ${current ? "picked" : ""}`}>
      <div className="list">
        {tournamentSelect}
        <h2>경기 선택</h2>
        <label style={{ marginTop: 0 }}><input type="checkbox" style={{ width: "auto" }} checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} /> 결과 미입력 경기만</label>
        {matches.filter((m) => !onlyEmpty || m.homeScore === null).map((m) => (
          <button key={m.id} className={m.id === selected ? "sel" : ""} onClick={() => setSelected(m.id)}>
            <span className="muted">{m.id} · {m.date.slice(5)}</span><br />
            {m.home} {m.homeScore ?? "-"}:{m.awayScore ?? "-"} {m.away}
          </button>
        ))}
      </div>
      <div>{current && <button className="ghost back" onClick={() => setSelected(null)}>← 경기 목록</button>}{current ? <MatchForm key={TOURNAMENT + current.id} sb={sb} tournament={TOURNAMENT} match={current} onSaved={afterSave} /> : <p className="muted">왼쪽에서 경기를 고르세요.</p>}</div>
    </div>
    </>
  );
}

// 큰 −/+ 버튼 스코어 입력 (휴대전화 현장 입력용)
function Stepper({ label, value, onChange, disabled }: { label: string; value: number | null; onChange: (v: number | null) => void; disabled?: boolean }) {
  const v = value ?? 0;
  return (
    <div className="stepper">
      <div className="team-label">{label}</div>
      <div className="num">{value ?? "-"}</div>
      <div className="btns">
        <button aria-label={`${label} 1점 빼기`} disabled={disabled || value === null || v === 0} onClick={() => onChange(v - 1)}>−</button>
        <button aria-label={`${label} 1점 더하기`} disabled={disabled} onClick={() => onChange(v + 1)}>+</button>
      </div>
    </div>
  );
}

const toNum = (v: string) => (v.trim() === "" ? null : Number(v));
const str = (v: number | null) => (v === null ? "" : String(v));

function MatchForm({ sb, tournament: TOURNAMENT, match, onSaved }: { sb: SupabaseClient; tournament: string; match: Match; onSaved: () => void }) {
  const [m, setM] = useState<Match>(match);
  const [pkMode, setPkMode] = useState(false);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [msg, setMsg] = useState<{ ok?: string; errors?: string[] }>({});
  const [reason, setReason] = useState("");
  const [historyKey, setHistoryKey] = useState(0);
  const set = <K extends keyof Match>(k: K, v: Match[K]) => setM((p) => ({ ...p, [k]: v }));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Match>(match); // 마지막으로 저장된 상태 (변경 여부 판단)
  const dirty = JSON.stringify({ ...m, zdp: m.zdp }) !== JSON.stringify(saved) || reason.trim() !== "";
  const status = m.forfeit ? "forfeit" : m.homePk !== null || m.awayPk !== null ? "pk" : pkMode ? "pk" : "normal";
  function setStatus(next: "normal" | "pk" | "forfeit") {
    setPkMode(next === "pk");
    setM((p) => ({
      ...p,
      forfeit: next === "forfeit",
      homePk: next === "pk" ? p.homePk ?? 0 : null,
      awayPk: next === "pk" ? p.awayPk ?? 0 : null,
      homeScore: next === "forfeit" && !(p.homeScore === 3 && p.awayScore === 0) && !(p.homeScore === 0 && p.awayScore === 3) ? null : p.homeScore,
      awayScore: next === "forfeit" && !(p.homeScore === 3 && p.awayScore === 0) && !(p.homeScore === 0 && p.awayScore === 3) ? null : p.awayScore,
      originalHomeScore: next === "forfeit" ? p.originalHomeScore ?? p.homeScore : null,
      originalAwayScore: next === "forfeit" ? p.originalAwayScore ?? p.awayScore : null,
    }));
  }

  const loadRecords = useCallback(async () => {
    const [g, c] = await Promise.all([
      sb.from("goals").select("*").eq("tournament_id", TOURNAMENT).eq("match_id", match.id).order("id"),
      sb.from("cards").select("*").eq("tournament_id", TOURNAMENT).eq("match_id", match.id).order("id"),
    ]);
    setGoals((g.data ?? []).map(goalFromRow));
    setCards((c.data ?? []).map(cardFromRow));
    setHistoryKey((k) => k + 1);
  }, [sb, match.id, TOURNAMENT]);
  useEffect(() => { loadRecords(); }, [loadRecords]);

  const goalSum = useMemo(() => ({
    home: goals.filter((g) => g.team === m.home).reduce((n, g) => n + g.goals, 0),
    away: goals.filter((g) => g.team === m.away).reduce((n, g) => n + g.goals, 0),
  }), [goals, m.home, m.away]);
  const { errors, warnings } = validateMatch(m, goalSum);

  async function save() {
    if (errors.length) { setMsg({ errors }); return; }
    if (saving) return; // 두 번 누름 방지
    setSaving(true);
    setMsg({});
    // 실패하면 성공 표시를 하지 않고, 입력한 값(m)은 그대로 둔다. 다시 누르면 같은 값으로 재시도된다.
    let failure: string | null = null;
    try {
      const { data, error } = await sb.from("matches").update({
        match_date: m.date, match_time: m.time || null,
        home_score: m.homeScore, away_score: m.awayScore, home_pk: m.homePk, away_pk: m.awayPk,
        forfeit: m.forfeit, original_home_score: m.originalHomeScore, original_away_score: m.originalAwayScore,
        excluded: m.excluded, excluded_reason: m.excludedReason || null,
        zdp_team: m.zdp?.team || null, zdp_number: m.zdp?.number || null, zdp_name: m.zdp?.name || null,
        note: m.note || null,
        edit_reason: reason.trim() || null,
      }).eq("tournament_id", TOURNAMENT).eq("id", m.id).select("id, home_score, away_score");
      if (error) failure = error.message;
      // 권한이 없거나 로그인이 풀리면 오류 없이 0건이 바뀔 수 있다. 실제로 바뀐 행이 돌아왔는지 확인한다.
      else if (!data || data.length !== 1) failure = "저장되지 않았습니다. 로그인이 풀렸거나 운영진 권한이 없습니다. 다시 로그인해 주세요.";
      else if (data[0].home_score !== m.homeScore || data[0].away_score !== m.awayScore) failure = "서버에 저장된 스코어가 입력값과 다릅니다. 새로고침 후 확인해 주세요.";
    } catch (e) {
      failure = `네트워크 오류로 저장하지 못했습니다 (${e instanceof Error ? e.message : "연결 끊김"}). 입력값은 그대로 있으니 연결을 확인하고 다시 저장해 주세요.`;
    } finally {
      setSaving(false);
    }
    if (failure) setMsg({ errors: [`저장 실패: ${failure}`] });
    else {
      setMsg({ ok: `저장 완료 · ${new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul" })} · 순위표·대진표에 바로 반영됩니다.` });
      setSaved(m); setReason(""); setHistoryKey((k) => k + 1); onSaved();
    }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{m.id} · {m.stage === "조별리그" ? `${m.group}조` : `${m.division} ${m.stage}`}</h2>
      <p className="muted">마지막 수정: {match.updatedBy ?? "-"} · {match.updatedAt ? new Date(match.updatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "-"}</p>

      <div className="scoreboard">
        <Stepper label={m.home} value={m.homeScore} onChange={(v) => setM((p) => ({ ...p, homeScore: v, awayScore: p.awayScore ?? 0 }))} disabled={m.forfeit} />
        <div className="vs">:</div>
        <Stepper label={m.away} value={m.awayScore} onChange={(v) => setM((p) => ({ ...p, awayScore: v, homeScore: p.homeScore ?? 0 }))} disabled={m.forfeit} />
      </div>
      {m.homeScore !== null && !m.forfeit && (
        <p style={{ textAlign: "center", margin: 0 }}><button className="ghost small" onClick={() => setM((p) => ({ ...p, homeScore: null, awayScore: null, homePk: null, awayPk: null }))}>결과 비우기 (미입력으로)</button></p>
      )}

      <label>경기 상태</label>
      <div className="seg">
        <button className={status === "normal" ? "on" : ""} onClick={() => setStatus("normal")}>정상</button>
        {m.stage !== "조별리그" && <button className={status === "pk" ? "on" : ""} onClick={() => setStatus("pk")}>승부차기</button>}
        <button className={status === "forfeit" ? "on" : ""} onClick={() => setStatus("forfeit")}>몰수</button>
      </div>

      {status === "pk" && (
        <div className="scoreboard small">
          <Stepper label={`PSO ${m.home}`} value={m.homePk} onChange={(v) => set("homePk", v)} />
          <div className="vs">:</div>
          <Stepper label={`PSO ${m.away}`} value={m.awayPk} onChange={(v) => set("awayPk", v)} />
        </div>
      )}
      {status === "forfeit" && (
        <>
          <label>몰수패 팀 (공식 스코어 3:0 자동 입력)</label>
          <div className="seg">
            <button className={m.homeScore === 0 && m.awayScore === 3 ? "on" : ""} onClick={() => setM((p) => ({ ...p, homeScore: 0, awayScore: 3 }))}>{m.home}</button>
            <button className={m.homeScore === 3 && m.awayScore === 0 ? "on" : ""} onClick={() => setM((p) => ({ ...p, homeScore: 3, awayScore: 0 }))}>{m.away}</button>
          </div>
          <div className="row">
            <div><label>실제 경기 {m.home} (있으면)</label><input inputMode="numeric" value={str(m.originalHomeScore)} onChange={(e) => set("originalHomeScore", toNum(e.target.value))} /></div>
            <div><label>실제 경기 {m.away} (있으면)</label><input inputMode="numeric" value={str(m.originalAwayScore)} onChange={(e) => set("originalAwayScore", toNum(e.target.value))} /></div>
          </div>
        </>
      )}

      <details className="more">
        <summary>날짜·시간, ZDP, 순위 제외, 비고</summary>
        <div className="row">
          <div><label>날짜</label><input type="date" value={m.date} onChange={(e) => set("date", e.target.value)} /></div>
          <div><label>시간</label><input type="time" value={m.time ?? ""} onChange={(e) => set("time", e.target.value || null)} /></div>
        </div>
        <div className="row">
          <div><label>ZDP 팀</label>
            <select value={m.zdp?.team ?? ""} onChange={(e) => set("zdp", { team: e.target.value, number: m.zdp?.number ?? "", name: m.zdp?.name ?? "" })}>
              <option value="">-</option><option>{m.home}</option><option>{m.away}</option>
            </select></div>
          <div><label>ZDP 배번</label><input value={m.zdp?.number ?? ""} onChange={(e) => set("zdp", { team: m.zdp?.team ?? "", number: e.target.value, name: m.zdp?.name ?? "" })} /></div>
          <div><label>ZDP 이름</label><input value={m.zdp?.name ?? ""} onChange={(e) => set("zdp", { team: m.zdp?.team ?? "", number: m.zdp?.number ?? "", name: e.target.value })} /></div>
        </div>
        <label><input type="checkbox" style={{ width: "auto" }} checked={m.excluded} onChange={(e) => set("excluded", e.target.checked)} /> 순위 계산에서 제외 (실격 등)</label>
        {m.excluded && <><label>제외 사유</label><input value={m.excludedReason ?? ""} onChange={(e) => set("excludedReason", e.target.value)} /></>}
        <label>비고</label><input value={m.note ?? ""} onChange={(e) => set("note", e.target.value)} />
      </details>

      <label>수정 사유 (정정할 때 적어 두면 변경 이력에 같이 남습니다)</label>
      <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 경기 기록지 확인 후 정정" />

      {errors.length > 0 && <ul className="err">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
      {warnings.length > 0 && <ul className="note">{warnings.map((x) => <li key={x}>{x}</li>)}</ul>}
      <div className="savebar">
        <button onClick={save} disabled={errors.length > 0 || saving || !dirty}>{saving ? "저장 중…" : dirty ? "결과 저장" : "변경 없음"}</button>
      </div>
      {msg.ok && <p className="ok">{msg.ok}</p>}
      {msg.errors && <ul className="err">{msg.errors.map((x) => <li key={x}>{x}</li>)}</ul>}

      <Records sb={sb} tournament={TOURNAMENT} match={m} goals={goals} cards={cards} reload={() => { loadRecords(); onSaved(); }} />
      <History key={historyKey} sb={sb} tournament={TOURNAMENT} matchId={m.id} />
    </div>
  );
}

const LABELS: Record<string, string> = {
  home_score: "홈 득점", away_score: "원정 득점", home_pk: "홈 승부차기", away_pk: "원정 승부차기",
  forfeit: "몰수", original_home_score: "실제 홈 득점", original_away_score: "실제 원정 득점",
  excluded: "순위 제외", excluded_reason: "제외 사유",
};
const show = (v: unknown) => (v === null || v === undefined ? "없음" : v === true ? "예" : v === false ? "아니오" : String(v));

type Log = { id: number; table_name: string; action: string; before: Record<string, unknown> | null; after: Record<string, unknown> | null; reason: string | null; changed_by: string; changed_at: string };

// 변경 이력: 바뀌기 전 → 바뀐 뒤. 복구가 필요하면 '전' 값을 보고 다시 입력한다.
function History({ sb, tournament, matchId }: { sb: SupabaseClient; tournament: string; matchId: string }) {
  const [logs, setLogs] = useState<Log[] | null>(null);
  useEffect(() => {
    sb.from("audit_logs").select("*").eq("tournament_id", tournament).eq("match_id", matchId)
      .order("changed_at", { ascending: false }).limit(50)
      .then(({ data }) => setLogs((data as Log[]) ?? []));
  }, [sb, tournament, matchId]);
  if (!logs) return null;
  const describe = (l: Log) => {
    if (l.table_name === "matches") {
      return Object.keys(LABELS).filter((k) => l.after && k in l.after).map((k) => `${LABELS[k] ?? k} ${show(l.before?.[k])} → ${show(l.after?.[k])}`).join(", ");
    }
    const r = (l.after ?? l.before) as Record<string, unknown>;
    const what = l.table_name === "goals" ? `골 ${r.team} ${r.player}${r.own_goal ? "(자책골)" : ""}` : `${r.card} ${r.team} ${r.player ?? ""}`;
    return `${what} ${l.action === "insert" ? "추가" : l.action === "delete" ? "삭제" : "수정"}`;
  };
  return (
    <>
      <h2>변경 이력</h2>
      {logs.length === 0 ? <p className="muted">아직 수정 기록이 없습니다.</p> : (
        <table><tbody>
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="team" style={{ whiteSpace: "nowrap" }}>{new Date(l.changed_at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</td>
              <td className="team">{describe(l)}{l.reason && <div className="muted">사유: {l.reason}</div>}</td>
              <td className="team muted">{l.changed_by}</td>
            </tr>
          ))}
        </tbody></table>
      )}
    </>
  );
}

function Records({ sb, tournament: TOURNAMENT, match, goals, cards, reload }: { sb: SupabaseClient; tournament: string; match: Match; goals: Goal[]; cards: Card[]; reload: () => void }) {
  const [g, setG] = useState({ team: match.home, player: "", shirt: "", minute: "", own: false, assist: "" });
  const [c, setC] = useState({ team: match.home, player: "", shirt: "", minute: "", card: "경고" });
  const [err, setErr] = useState("");
  const done = (error: { message: string } | null) => { setErr(error ? `저장 실패: ${error.message}` : ""); if (!error) reload(); };

  return (
    <>
      <h2>득점자 ({goals.length}골)</h2>
      <table><tbody>
        {goals.map((x) => (
          <tr key={x.id}><td className="team">{x.team}</td><td className="team">{x.player}{x.ownGoal && " (자책골)"}{x.assist && <span className="muted"> · 도움 {x.assist}</span>}</td><td>{x.shirtNumber}</td><td>{x.minute}</td>
            <td><button className="ghost" onClick={async () => done((await sb.from("goals").delete().eq("id", x.id)).error)}>삭제</button></td></tr>
        ))}
      </tbody></table>
      <div className="row">
        <select value={g.team} onChange={(e) => setG({ ...g, team: e.target.value })}><option>{match.home}</option><option>{match.away}</option></select>
        <input placeholder="선수 이름" value={g.player} onChange={(e) => setG({ ...g, player: e.target.value })} />
        <input placeholder="배번" value={g.shirt} onChange={(e) => setG({ ...g, shirt: e.target.value })} />
        <input placeholder="시간" value={g.minute} onChange={(e) => setG({ ...g, minute: e.target.value })} />
        <input placeholder="도움 (있으면)" value={g.assist} disabled={g.own} onChange={(e) => setG({ ...g, assist: e.target.value })} />
        <label style={{ margin: 0 }}><input type="checkbox" style={{ width: "auto" }} checked={g.own} onChange={(e) => setG({ ...g, own: e.target.checked })} /> 자책골</label>
        <button disabled={!g.player.trim()} onClick={async () => {
          const { error } = await sb.from("goals").insert({ tournament_id: TOURNAMENT, match_id: match.id, team: g.team, player: g.player.trim(), shirt_number: g.shirt || null, minute: g.minute || null, own_goal: g.own, ...(g.assist.trim() && !g.own ? { assist: g.assist.trim() } : {}) });
          if (!error) setG({ ...g, player: "", shirt: "", minute: "", own: false, assist: "" });
          done(error);
        }}>골 추가</button>
      </div>
      <p className="muted">자책골은 골이 인정된 팀(득을 본 팀)으로 고르고, 이름 칸에 실제 선수를 적으세요.</p>

      <h2>경고·퇴장 ({cards.length}건)</h2>
      <table><tbody>
        {cards.map((x) => (
          <tr key={x.id}><td className="team">{x.team}</td><td className="team">{x.player}</td><td>{x.shirtNumber}</td><td>{x.card}</td><td>{x.minute}</td>
            <td><button className="ghost" onClick={async () => done((await sb.from("cards").delete().eq("id", x.id)).error)}>삭제</button></td></tr>
        ))}
      </tbody></table>
      <div className="row">
        <select value={c.team} onChange={(e) => setC({ ...c, team: e.target.value })}><option>{match.home}</option><option>{match.away}</option></select>
        <input placeholder="선수 이름" value={c.player} onChange={(e) => setC({ ...c, player: e.target.value })} />
        <input placeholder="배번" value={c.shirt} onChange={(e) => setC({ ...c, shirt: e.target.value })} />
        <select value={c.card} onChange={(e) => setC({ ...c, card: e.target.value })}><option>경고</option><option>퇴장</option></select>
        <input placeholder="시간" value={c.minute} onChange={(e) => setC({ ...c, minute: e.target.value })} />
        <button onClick={async () => {
          const { error } = await sb.from("cards").insert({ tournament_id: TOURNAMENT, match_id: match.id, team: c.team, player: c.player || null, shirt_number: c.shirt || null, card: c.card, minute: c.minute || null });
          if (!error) setC({ ...c, player: "", shirt: "", minute: "" });
          done(error);
        }}>카드 추가</button>
      </div>
      {err && <p className="err">{err}</p>}
    </>
  );
}

// 기록지 CSV 가져오기: 여러 경기의 득점·카드를 한 번에 넣는다. 미리보기에서 오류가 없을 때만 반영 버튼이 켜진다.
// 실제 반영은 DB 함수 import_match_records 하나로 해서, 중간에 실패하면 아무것도 안 바뀐다.
function SheetImport({ sb, tournament, matches, onDone }: { sb: SupabaseClient; tournament: string; matches: Match[]; onDone: () => void }) {
  const [goalsCsv, setGoalsCsv] = useState("");
  const [cardsCsv, setCardsCsv] = useState("");
  const [existing, setExisting] = useState<{ goals: Goal[]; cards: Card[] }>({ goals: [], cards: [] });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadExisting = useCallback(async () => {
    const [g, c] = await Promise.all([
      sb.from("goals").select("*").eq("tournament_id", tournament),
      sb.from("cards").select("*").eq("tournament_id", tournament),
    ]);
    setExisting({ goals: (g.data ?? []).map(goalFromRow), cards: (c.data ?? []).map(cardFromRow) });
  }, [sb, tournament]);
  useEffect(() => { loadExisting(); }, [loadExisting]);

  const plan = useMemo(
    () => (goalsCsv.trim() || cardsCsv.trim() ? planSheetImport(goalsCsv, cardsCsv, matches, existing) : null),
    [goalsCsv, cardsCsv, matches, existing],
  );

  const readFile = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) f.text().then(set);
    e.target.value = "";
  };

  async function apply() {
    if (!plan || plan.errors.length) return;
    setBusy(true);
    const { data, error } = await sb.rpc("import_match_records", {
      t: tournament, goal_matches: plan.goalMatches, card_matches: plan.cardMatches, goal_rows: plan.goalRows, card_rows: plan.cardRows,
    });
    setBusy(false);
    if (error) { setResult({ ok: false, text: `반영 실패 (아무것도 바뀌지 않았습니다): ${error.message}` }); return; }
    const r = data as { goals: number; cards: number; deleted_goals: number; deleted_cards: number };
    setResult({ ok: true, text: `반영 완료: ${plan.matches.length}경기, 득점 ${r.goals}골·카드 ${r.cards}장 입력 (기존 득점 ${r.deleted_goals}행·카드 ${r.deleted_cards}행 교체)` });
    setGoalsCsv(""); setCardsCsv("");
    loadExisting(); onDone();
  }

  return (
    <div className="card" style={{ marginTop: 12 }}>
      <h2 style={{ marginTop: 0 }}>기록지 CSV 가져오기</h2>
      <p className="muted">
        CSV에 나온 경기는 그 경기의 기존 득점(또는 카드)을 전부 지우고 CSV 내용으로 바꿉니다. 같은 파일을 두 번 넣어도 결과가 같습니다.
        득점 열: 경기번호,팀,선수,골,배번,시간,자책골(Y) · 카드 열: 경기번호,팀,선수,카드(경고/퇴장),배번,시간
      </p>
      <label>득점 CSV <input type="file" accept=".csv,text/csv" style={{ width: "auto" }} onChange={readFile(setGoalsCsv)} /></label>
      <textarea rows={6} value={goalsCsv} onChange={(e) => setGoalsCsv(e.target.value)} placeholder="경기번호,팀,선수,골,배번,시간,자책골,도움,도움배번 (도움 열은 선택)" style={{ width: "100%", fontFamily: "monospace" }} />
      <label>카드 CSV <input type="file" accept=".csv,text/csv" style={{ width: "auto" }} onChange={readFile(setCardsCsv)} /></label>
      <textarea rows={4} value={cardsCsv} onChange={(e) => setCardsCsv(e.target.value)} placeholder="경기번호,팀,선수,카드,배번,시간" style={{ width: "100%", fontFamily: "monospace" }} />

      {plan && (
        <>
          <h2>미리보기</h2>
          {plan.errors.length > 0 && <div className="err"><b>반영할 수 없습니다</b><ul>{plan.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
          {plan.warnings.length > 0 && <ul className="muted">{plan.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          <table>
            <thead><tr><th>경기</th><th>대진·스코어</th><th>득점자 합계</th><th>카드</th><th>교체되는 기존 기록</th></tr></thead>
            <tbody>
              {plan.matches.map((p) => (
                <tr key={p.match.id}>
                  <td>{p.match.id}</td>
                  <td className="team">{p.match.home} {p.match.homeScore ?? "-"}:{p.match.awayScore ?? "-"} {p.match.away}</td>
                  <td className={p.scoreMismatch ? "err" : ""}>{p.goals ? `${p.goals.home}:${p.goals.away}` : "그대로"}</td>
                  <td>{p.cards === null ? "그대로" : `${p.cards}장`}</td>
                  <td>{p.replacedGoals || p.replacedCards ? `득점 ${p.replacedGoals}·카드 ${p.replacedCards}` : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted">득점 {plan.goalRows.length}행 · 카드 {plan.cardRows.length}행{plan.uncertain > 0 && ` · 판독 확인 필요 ${plan.uncertain}행`}</p>
          <button disabled={busy || plan.errors.length > 0} onClick={apply}>{busy ? "반영 중…" : `${plan.matches.length}경기 반영`}</button>
        </>
      )}
      {result && <p className={result.ok ? "" : "err"}>{result.text}</p>}
    </div>
  );
}
