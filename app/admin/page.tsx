"use client";

// 운영진 화면: 로그인 → 경기 선택 → 결과·득점자·카드 입력/정정.
// 쓰기 권한은 화면이 아니라 DB 권한(RLS, admins 표)이 막는다. 이 화면은 입력을 편하게 할 뿐이다.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { cardFromRow, getBrowserClient, goalFromRow, matchFromRow, supabaseConfigured } from "@/lib/supabase";
import { validateMatch } from "@/lib/validate";
import type { Card, Goal, Match } from "@/lib/types";

const TOURNAMENT = process.env.NEXT_PUBLIC_TOURNAMENT_ID ?? "19";

export default function AdminPage() {
  if (!supabaseConfigured()) {
    return (
      <div className="card">
        아직 DB(Supabase)에 연결되지 않았습니다. 지금 공개 화면은 저장소 CSV를 보여주고 있어서 여기서 수정할 수 없습니다.
      </div>
    );
  }
  return <Admin sb={getBrowserClient()} />;
}

function Admin({ sb }: { sb: SupabaseClient }) {
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);

  useEffect(() => {
    if (!session) { setIsAdmin(null); return; }
    sb.from("admins").select("user_id").eq("user_id", session.user.id).maybeSingle()
      .then(({ data }) => setIsAdmin(Boolean(data)));
  }, [sb, session]);

  if (!session) return <Login sb={sb} />;
  return (
    <div className="admin">
      <p className="muted">
        {session.user.email} 로그인됨 · <button className="ghost" onClick={() => sb.auth.signOut()}>로그아웃</button>
      </p>
      {isAdmin === false && <div className="card err">이 계정은 운영진으로 등록되어 있지 않아 수정할 수 없습니다.</div>}
      {isAdmin && <Editor sb={sb} />}
    </div>
  );
}

function Login({ sb }: { sb: SupabaseClient }) {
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
      <p><button type="submit">로그인</button></p>
      {err && <p className="err">{err}</p>}
    </form>
  );
}

function Editor({ sb }: { sb: SupabaseClient }) {
  const [matches, setMatches] = useState<Match[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data, error } = await sb.from("matches").select("*").eq("tournament_id", TOURNAMENT);
    if (error) throw error;
    setMatches(data.map(matchFromRow).sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? ""))));
  }, [sb]);
  useEffect(() => { load(); }, [load]);

  const current = matches.find((m) => m.id === selected) ?? null;
  return (
    <div className="cols">
      <div className="list">
        <h2>경기 선택</h2>
        {matches.map((m) => (
          <button key={m.id} className={m.id === selected ? "sel" : ""} onClick={() => setSelected(m.id)}>
            <span className="muted">{m.id} · {m.date.slice(5)}</span><br />
            {m.home} {m.homeScore ?? "-"}:{m.awayScore ?? "-"} {m.away}
          </button>
        ))}
      </div>
      <div>{current ? <MatchForm key={current.id + current.updatedAt} sb={sb} match={current} onSaved={load} /> : <p className="muted">왼쪽에서 경기를 고르세요.</p>}</div>
    </div>
  );
}

const toNum = (v: string) => (v.trim() === "" ? null : Number(v));
const str = (v: number | null) => (v === null ? "" : String(v));

function MatchForm({ sb, match, onSaved }: { sb: SupabaseClient; match: Match; onSaved: () => void }) {
  const [m, setM] = useState<Match>(match);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [msg, setMsg] = useState<{ ok?: string; errors?: string[] }>({});
  const set = <K extends keyof Match>(k: K, v: Match[K]) => setM((p) => ({ ...p, [k]: v }));

  const loadRecords = useCallback(async () => {
    const [g, c] = await Promise.all([
      sb.from("goals").select("*").eq("tournament_id", TOURNAMENT).eq("match_id", match.id).order("id"),
      sb.from("cards").select("*").eq("tournament_id", TOURNAMENT).eq("match_id", match.id).order("id"),
    ]);
    setGoals((g.data ?? []).map(goalFromRow));
    setCards((c.data ?? []).map(cardFromRow));
  }, [sb, match.id]);
  useEffect(() => { loadRecords(); }, [loadRecords]);

  const goalSum = useMemo(() => ({
    home: goals.filter((g) => g.team === m.home).reduce((n, g) => n + g.goals, 0),
    away: goals.filter((g) => g.team === m.away).reduce((n, g) => n + g.goals, 0),
  }), [goals, m.home, m.away]);
  const { errors, warnings } = validateMatch(m, goalSum);

  async function save() {
    if (errors.length) { setMsg({ errors }); return; }
    const { error } = await sb.from("matches").update({
      match_date: m.date, match_time: m.time || null,
      home_score: m.homeScore, away_score: m.awayScore, home_pk: m.homePk, away_pk: m.awayPk,
      forfeit: m.forfeit, original_home_score: m.originalHomeScore, original_away_score: m.originalAwayScore,
      excluded: m.excluded, excluded_reason: m.excludedReason || null,
      zdp_team: m.zdp?.team || null, zdp_number: m.zdp?.number || null, zdp_name: m.zdp?.name || null,
      note: m.note || null,
    }).eq("tournament_id", TOURNAMENT).eq("id", m.id);
    if (error) setMsg({ errors: [`저장 실패: ${error.message}`] });
    else { setMsg({ ok: "저장했습니다. 공개 화면에 바로 반영됩니다." }); onSaved(); }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>{m.id} · {m.stage === "조별리그" ? `${m.group}조` : `${m.division} ${m.stage}`}</h2>
      <p className="muted">마지막 수정: {match.updatedBy ?? "-"} · {match.updatedAt ? new Date(match.updatedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "-"}</p>

      <div className="row">
        <div><label>날짜</label><input type="date" value={m.date} onChange={(e) => set("date", e.target.value)} /></div>
        <div><label>시간</label><input type="time" value={m.time ?? ""} onChange={(e) => set("time", e.target.value || null)} /></div>
      </div>

      <div className="row">
        <div><label>{m.home} 득점</label><input inputMode="numeric" value={str(m.homeScore)} onChange={(e) => set("homeScore", toNum(e.target.value))} /></div>
        <div><label>{m.away} 득점</label><input inputMode="numeric" value={str(m.awayScore)} onChange={(e) => set("awayScore", toNum(e.target.value))} /></div>
        {m.stage !== "조별리그" && <>
          <div><label>승부차기 {m.home}</label><input inputMode="numeric" value={str(m.homePk)} onChange={(e) => set("homePk", toNum(e.target.value))} /></div>
          <div><label>승부차기 {m.away}</label><input inputMode="numeric" value={str(m.awayPk)} onChange={(e) => set("awayPk", toNum(e.target.value))} /></div>
        </>}
      </div>

      <label><input type="checkbox" style={{ width: "auto" }} checked={m.forfeit} onChange={(e) => set("forfeit", e.target.checked)} /> 몰수 경기 (공식 스코어는 3:0 / 0:3으로 입력)</label>
      {m.forfeit && (
        <div className="row">
          <div><label>실제 경기 {m.home} (있으면)</label><input inputMode="numeric" value={str(m.originalHomeScore)} onChange={(e) => set("originalHomeScore", toNum(e.target.value))} /></div>
          <div><label>실제 경기 {m.away} (있으면)</label><input inputMode="numeric" value={str(m.originalAwayScore)} onChange={(e) => set("originalAwayScore", toNum(e.target.value))} /></div>
        </div>
      )}

      <label><input type="checkbox" style={{ width: "auto" }} checked={m.excluded} onChange={(e) => set("excluded", e.target.checked)} /> 순위 계산에서 제외 (실격 등)</label>
      {m.excluded && <><label>제외 사유</label><input value={m.excludedReason ?? ""} onChange={(e) => set("excludedReason", e.target.value)} /></>}

      <div className="row">
        <div><label>ZDP 팀</label>
          <select value={m.zdp?.team ?? ""} onChange={(e) => set("zdp", { team: e.target.value, number: m.zdp?.number ?? "", name: m.zdp?.name ?? "" })}>
            <option value="">-</option><option>{m.home}</option><option>{m.away}</option>
          </select></div>
        <div><label>ZDP 배번</label><input value={m.zdp?.number ?? ""} onChange={(e) => set("zdp", { team: m.zdp?.team ?? "", number: e.target.value, name: m.zdp?.name ?? "" })} /></div>
        <div><label>ZDP 이름</label><input value={m.zdp?.name ?? ""} onChange={(e) => set("zdp", { team: m.zdp?.team ?? "", number: m.zdp?.number ?? "", name: e.target.value })} /></div>
      </div>
      <label>비고</label><input value={m.note ?? ""} onChange={(e) => set("note", e.target.value)} />

      {errors.length > 0 && <ul className="err">{errors.map((x) => <li key={x}>{x}</li>)}</ul>}
      {warnings.length > 0 && <ul className="note">{warnings.map((x) => <li key={x}>{x}</li>)}</ul>}
      <p><button onClick={save} disabled={errors.length > 0}>결과 저장</button></p>
      {msg.ok && <p className="ok">{msg.ok}</p>}
      {msg.errors && <ul className="err">{msg.errors.map((x) => <li key={x}>{x}</li>)}</ul>}

      <Records sb={sb} match={m} goals={goals} cards={cards} reload={() => { loadRecords(); onSaved(); }} />
    </div>
  );
}

function Records({ sb, match, goals, cards, reload }: { sb: SupabaseClient; match: Match; goals: Goal[]; cards: Card[]; reload: () => void }) {
  const [g, setG] = useState({ team: match.home, player: "", shirt: "", minute: "", own: false });
  const [c, setC] = useState({ team: match.home, player: "", shirt: "", minute: "", card: "경고" });
  const [err, setErr] = useState("");
  const done = (error: { message: string } | null) => { setErr(error ? `저장 실패: ${error.message}` : ""); if (!error) reload(); };

  return (
    <>
      <h2>득점자 ({goals.length}골)</h2>
      <table><tbody>
        {goals.map((x) => (
          <tr key={x.id}><td className="team">{x.team}</td><td className="team">{x.player}{x.ownGoal && " (자책골)"}</td><td>{x.shirtNumber}</td><td>{x.minute}</td>
            <td><button className="ghost" onClick={async () => done((await sb.from("goals").delete().eq("id", x.id)).error)}>삭제</button></td></tr>
        ))}
      </tbody></table>
      <div className="row">
        <select value={g.team} onChange={(e) => setG({ ...g, team: e.target.value })}><option>{match.home}</option><option>{match.away}</option></select>
        <input placeholder="선수 이름" value={g.player} onChange={(e) => setG({ ...g, player: e.target.value })} />
        <input placeholder="배번" value={g.shirt} onChange={(e) => setG({ ...g, shirt: e.target.value })} />
        <input placeholder="시간" value={g.minute} onChange={(e) => setG({ ...g, minute: e.target.value })} />
        <label style={{ margin: 0 }}><input type="checkbox" style={{ width: "auto" }} checked={g.own} onChange={(e) => setG({ ...g, own: e.target.checked })} /> 자책골</label>
        <button disabled={!g.player.trim()} onClick={async () => {
          const { error } = await sb.from("goals").insert({ tournament_id: TOURNAMENT, match_id: match.id, team: g.team, player: g.player.trim(), shirt_number: g.shirt || null, minute: g.minute || null, own_goal: g.own });
          if (!error) setG({ ...g, player: "", shirt: "", minute: "", own: false });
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
