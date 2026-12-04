"use client";

// 모바일 결과 입력 (2단계). 종이 기록지를 보면서 한 단계씩 옮기고, 검토 뒤 한 번에 확정한다.
// - 입력 중에는 서버 임시 저장(match_drafts)에 자동으로 남는다. 공개 화면에는 확정 전까지 안 나온다.
// - 폰 브라우저 저장은 서버 저장이 실패했을 때 되살리는 용도로만 쓴다.
// - 확정은 confirm_match_draft 하나로: 시작할 때 본 경기 버전과 다르면 거절된다(다른 운영진이 먼저 고친 경우).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { dayPostText } from "@/lib/post-text";
import { CORRECTION_CATEGORIES, correctionNoticeText } from "@/lib/corrections";
import { cardBlocks, paginate } from "@/lib/day-card";
import { cardFromRow, getBrowserClient, goalFromRow, MATCH_COLUMNS, matchFromRow, supabaseConfigured } from "@/lib/supabase";
import type { Match } from "@/lib/types";
import type { TournamentRules } from "@/lib/tournament-rules";
import { pomLabel } from "@/lib/league";
import {
  checkInput, emptyCard, emptyGoal, lookupName, minuteKey, newPlayerCandidates, pkAllowed, pkRequired,
  stateFromRecords, stepsFor, toPayload, type InputCard, type InputGoal, type InputState, type RosterEntry,
} from "@/lib/match-input";
import { Login } from "../../../admin/AdminApp";

type T = { id: string; slug: string; name: string; rules: TournamentRules; isDemo?: boolean };
type CorrectionResult = { id: string; category: string; lines: string[] };
type Draft = { match_id: string; data: InputState; base_version: string | null; rev: number; status: "draft" | "confirmed"; updated_by: string | null; updated_at: string };

export default function InputApp({ tournament, matchId }: { tournament: T; matchId?: string }) {
  if (!supabaseConfigured()) return <div className="admin card">DB에 연결되지 않은 환경이라 입력할 수 없습니다.</div>;
  return <Gate tournament={tournament} matchId={matchId} />;
}

function Gate({ tournament, matchId }: { tournament: T; matchId?: string }) {
  const sb = useMemo(() => getBrowserClient(), []);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, [sb]);
  if (session === undefined) return <div className="admin mi"><p className="muted">불러오는 중…</p></div>;
  if (!session) return <div className="admin mi"><Login sb={sb} /></div>;
  return (
    <>
      {matchId
        ? <MatchInput sb={sb} t={tournament} matchId={matchId} me={session.user.email ?? ""} />
        : <MatchList sb={sb} t={tournament} footer={
            <p className="muted mi-account">{session.user.email} 로그인됨 · <button className="ghost" onClick={() => sb.auth.signOut()}>로그아웃</button></p>
          } />}
    </>
  );
}

const when = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const stageLabel = (m: Match) => (m.stageType === "group" ? `${m.group}조` : m.stageType === "knockout" ? `${m.division ?? ""} ${m.stage}`.trim() : m.stage);

// ───────────────────────── 경기 목록 ─────────────────────────
function MatchList({ sb, t, footer }: { sb: SupabaseClient; t: T; footer?: React.ReactNode }) {
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [drafts, setDrafts] = useState<Map<string, Draft>>(new Map());
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [demo, setDemo] = useState(false);
  const [only, setOnly] = useState<"todo" | "all">("todo");
  const [msg, setMsg] = useState("");
  const [postText, setPostText] = useState<{ date: string; text: string; pages: number; v: number } | null>(null);
  const [copied, setCopied] = useState("");

  const load = useCallback(async () => {
    const [mine, ms, ds, tr] = await Promise.all([
      sb.rpc("my_tournaments"),
      sb.from("matches").select(MATCH_COLUMNS as "*").eq("tournament_id", t.id),
      sb.from("match_drafts").select("match_id,status,updated_by,updated_at,rev").eq("tournament_id", t.id),
      sb.from("tournaments").select("is_demo").eq("id", t.id).maybeSingle(),
    ]);
    setAllowed(((mine.data ?? []) as { id: string }[]).some((x) => x.id === t.id));
    setMatches((ms.data ?? []).map(matchFromRow).sort((a, b) => (a.date + (a.time ?? "") + a.id).localeCompare(b.date + (b.time ?? "") + b.id)));
    setDrafts(new Map(((ds.data ?? []) as Draft[]).map((d) => [d.match_id, d])));
    setDemo(Boolean((tr.data as { is_demo?: boolean } | null)?.is_demo));
  }, [sb, t.id]);
  useEffect(() => { load(); }, [load]);

  if (allowed === false) return <div className="admin mi"><div className="card err">이 계정은 이 대회의 운영진이 아니라 입력할 수 없습니다. 아래에서 로그아웃하고 운영진 계정으로 다시 로그인해 주세요.</div>{footer}</div>;
  if (!matches) return <div className="admin mi"><p className="muted">불러오는 중…</p></div>;
  const status = (m: Match) => {
    const d = drafts.get(m.id);
    if (d?.status === "draft") return { k: "draft", text: `입력 중 · ${d.updated_by?.split("@")[0] ?? ""} ${when(d.updated_at)}` };
    return m.homeScore === null ? { k: "none", text: "결과 없음" } : { k: "done", text: "확정" };
  };
  const shown = matches.filter((m) => only === "all" || status(m).k !== "done");
  const byDate = new Map<string, Match[]>();
  for (const m of shown) byDate.set(m.date, [...(byDate.get(m.date) ?? []), m]);

  const pom = pomLabel(t.rules);
  async function copyDay(date: string) {
    const day = matches!.filter((m) => m.date === date);
    const { data } = await sb.from("goals").select("*").eq("tournament_id", t.id).in("match_id", day.map((m) => m.id)).order("id");
    const round = day[0].round ? ` ${day[0].round}라운드` : "";
    const text = (demo ? "[시연용 · 실제 기록 아님]\n" : "") + dayPostText(`${t.name}${round} · ${date.replaceAll("-", ".")}`, day, (data ?? []).map(goalFromRow), pom);
    const pages = paginate(cardBlocks(day, (data ?? []).map(goalFromRow))).length;
    setPostText({ date, text, pages, v: Date.now() });
    try { await navigator.clipboard.writeText(text); setCopied(date); setTimeout(() => setCopied(""), 2000); } catch { /* 복사가 막히면 아래 글상자에서 직접 복사 */ }
  }

  async function reset() {
    if (!confirm("시연용 대회를 원본 상태로 되돌립니다. 이 대회에서 입력·정정한 내용과 이력이 모두 지워집니다. 계속할까요?")) return;
    const { data, error } = await sb.rpc("reset_demo_tournament", { t: t.id });
    setMsg(error ? `초기화 실패: ${error.message}` : `초기화 완료: ${(data as { matches: number }).matches}경기`);
    load();
  }

  return (
    <div className="admin mi">
      <div className="mi-head">
        <h1>결과 입력</h1>
        <p className="muted">경기를 고르고 종이 기록지 순서대로 입력하세요. 확정하기 전까지는 공개 화면에 나오지 않습니다.</p>
      </div>
      <div className="seg mi-filter">
        <button className={only === "todo" ? "on" : ""} onClick={() => setOnly("todo")}>입력할 경기</button>
        <button className={only === "all" ? "on" : ""} onClick={() => setOnly("all")}>전체</button>
      </div>
      {shown.length === 0 && <div className="card empty">입력할 경기가 없습니다. 확정된 경기를 고치려면 ‘전체’를 누르세요.</div>}
      {[...byDate].map(([date, ms]) => (
        <section key={date} className="mi-day">
          <div className="mi-day-head">
            <h2>{date.replaceAll("-", ".")}{ms[0].round ? ` · ${ms[0].round}라운드` : ""}</h2>
            {matches.some((m) => m.date === date && m.homeScore !== null) && <button className="ghost mi-copy" onClick={() => copyDay(date)}>{copied === date ? "글 복사됨 ✓" : "게시용 글·카드"}</button>}
          </div>
          {postText?.date === date && (
            <div className="card mi-post">
              <textarea readOnly value={postText.text} rows={Math.min(14, postText.text.split("\n").length + 1)} onFocus={(e) => e.currentTarget.select()} />
              <p className="muted">확정된 경기 기록에서 만든 글입니다. 기존 게시물 디자인·캡션에 붙여 쓰세요. 도움·{pom}는 입력된 경기만 들어갑니다.</p>
              {postText.pages > 0 && (
                <div className="mi-cards">
                  {Array.from({ length: postText.pages }, (_, i) => {
                    const src = `/${t.slug}/card/day/${date}?page=${i + 1}&v=${postText.v}`;
                    return (
                      <a key={i} href={src} download={`${t.slug}-${date}-${i + 1}.png`} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`결과 카드 ${i + 1}`} loading="lazy" />
                      </a>
                    );
                  })}
                  <p className="muted">결과 카드(1080×1350) {postText.pages}장. 눌러서 저장하세요. 기존 디자인을 쓰신다면 위 글만 쓰셔도 됩니다.</p>
                </div>
              )}
            </div>
          )}
          {ms.map((m) => {
            const s = status(m);
            return (
              <Link key={m.id} href={`/${t.slug}/admin/input/${encodeURIComponent(m.id)}`} className={`mi-match ${s.k}`}>
                <span className="mi-id">{m.id} · {stageLabel(m)}</span>
                <span className="mi-teams"><b>{m.home}</b><span className="mi-score">{m.homeScore ?? "-"} : {m.awayScore ?? "-"}</span><b>{m.away}</b></span>
                <span className={`mi-chip ${s.k}`}>{s.text}</span>
              </Link>
            );
          })}
        </section>
      ))}
      <p className="muted mi-links"><Link href={`/${t.slug}/admin`}>PC용 운영진 화면</Link> · <Link href={`/${t.slug}`}>대회 화면</Link></p>
      {demo && (
        <div className="card mi-demo">
          <b>시연용 대회</b>
          <p className="muted">실제 대회와 분리된 복사본입니다. 시연이 끝나면 원본 상태로 되돌릴 수 있습니다.</p>
          <button className="ghost" onClick={reset}>원본 상태로 되돌리기</button>
          {msg && <p className="muted">{msg}</p>}
        </div>
      )}
      {footer}
    </div>
  );
}

// ───────────────────────── 경기 한 개 입력 ─────────────────────────
type SaveState = { k: "idle" | "saving" | "saved" | "failed" | "other"; at?: string; who?: string; text?: string };
const localKey = (t: string, m: string) => `rl-input:${t}:${m}`;
const readLocal = (k: string): { rev: number; base: string | null; data: InputState } | null => {
  try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch { return null; }
};
const writeLocal = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 공간이 막혀 있으면 서버 저장만 쓴다 */ } };
const dropLocal = (k: string) => { try { localStorage.removeItem(k); } catch { /* 무시 */ } };

function MatchInput({ sb, t, matchId, me }: { sb: SupabaseClient; t: T; matchId: string; me: string }) {
  const [match, setMatch] = useState<Match | null>(null);
  const [version, setVersion] = useState<string | null>(null);
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [s, setS] = useState<InputState | null>(null);
  const [notice, setNotice] = useState<{ text: string; action?: { label: string; run: () => void } } | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [step, setStep] = useState(0);
  const [save, setSave] = useState<SaveState>({ k: "idle" });
  const [done, setDone] = useState<{ at: string; correction: CorrectionResult | null } | null>(null);
  const rev = useRef(0);
  const dirty = useRef(false);
  const hadResult = useRef(false);
  const steps = stepsFor(t.rules);
  const lk = localKey(t.id, matchId);

  const load = useCallback(async () => {
    setLoadErr(""); setNotice(null); setDone(null); dirty.current = false;
    const mr = await sb.from("matches").select(MATCH_COLUMNS as "*").eq("tournament_id", t.id).eq("id", matchId).maybeSingle();
    if (mr.error || !mr.data) { setLoadErr(mr.error ? `불러오기 실패: ${mr.error.message}` : "없는 경기입니다."); return; }
    const m = matchFromRow(mr.data);
    const [g, c, pl, tg, tc, dr] = await Promise.all([
      sb.from("goals").select("*").eq("tournament_id", t.id).eq("match_id", matchId).order("id"),
      sb.from("cards").select("*").eq("tournament_id", t.id).eq("match_id", matchId).order("id"),
      sb.from("players").select("team,name,shirt_number").eq("tournament_id", t.id).in("team", [m.home, m.away]),
      sb.from("goals").select("team,player,shirt_number,own_goal").eq("tournament_id", t.id).in("team", [m.home, m.away]),
      sb.from("cards").select("team,player,shirt_number").eq("tournament_id", t.id).in("team", [m.home, m.away]),
      sb.from("match_drafts").select("*").eq("tournament_id", t.id).eq("match_id", matchId).maybeSingle(),
    ]);
    if (dr.error && dr.error.code !== "PGRST116") { setLoadErr(`권한이 없거나 불러오지 못했습니다: ${dr.error.message}`); return; }
    const r: RosterEntry[] = [
      ...((pl.data ?? []) as { team: string; name: string; shirt_number: string | null }[]).map((p) => ({ team: p.team, number: p.shirt_number ?? "", name: p.name, registered: true })),
      ...((tg.data ?? []) as { team: string; player: string; shirt_number: string | null; own_goal: boolean }[]).filter((x) => !x.own_goal && x.player)
        .map((x) => ({ team: x.team, number: x.shirt_number ?? "", name: x.player, registered: false })),
      ...((tc.data ?? []) as { team: string; player: string | null; shirt_number: string | null }[]).filter((x) => x.player)
        .map((x) => ({ team: x.team, number: x.shirt_number ?? "", name: x.player!, registered: false })),
    ];
    const fromDb = stateFromRecords(m, (g.data ?? []).map(goalFromRow), (c.data ?? []).map(cardFromRow));
    const v = (mr.data as { updated_at: string | null }).updated_at;
    const d = dr.data as Draft | null;
    rev.current = d?.rev ?? 0;
    hadResult.current = m.homeScore !== null;
    setMatch(m); setVersion(v); setRoster(r);

    const local = readLocal(lk);
    if (d?.status === "draft" && d.base_version === v) {
      setS(d.data);
      setNotice({ text: `${d.updated_by === me ? "내가" : d.updated_by?.split("@")[0] + " 님이"} ${when(d.updated_at)}에 입력하던 내용을 이어서 엽니다.`, action: { label: "버리고 저장된 기록으로", run: () => { setS(fromDb); dirty.current = true; setNotice(null); } } });
    } else if (d?.status === "draft") {
      setS(fromDb);
      setNotice({ text: `${when(d.updated_at)}의 임시 입력은 그 뒤에 경기 기록이 바뀌어서 열지 않았습니다.`, action: { label: "그래도 임시 입력 불러오기", run: () => { setS(d.data); dirty.current = true; setNotice(null); } } });
    } else {
      setS(fromDb);
    }
    if (local && local.rev > rev.current && local.base === v) {
      setNotice({ text: "서버에 저장되지 못한 입력이 이 폰에 남아 있습니다.", action: { label: "폰에 남은 입력 되살리기", run: () => { setS(local.data); dirty.current = true; setNotice(null); } } });
    }
  }, [sb, t.id, matchId, me, lk]);
  useEffect(() => { load(); }, [load]);

  // 자동 저장: 입력이 바뀌고 1.2초 동안 더 바뀌지 않으면 서버에 저장. 늦게 도착한 옛 요청은 서버가 rev로 거른다.
  useEffect(() => {
    if (!s || !dirty.current || done) return;
    const next = rev.current + 1;
    writeLocal(lk, { rev: next, base: version, data: s });
    const timer = setTimeout(async () => {
      rev.current = next;
      setSave({ k: "saving" });
      const { data, error } = await sb.rpc("save_match_draft", { t: t.id, m: matchId, p_data: s, p_base: version, p_rev: next });
      if (error) { setSave({ k: "failed", text: error.message }); return; }
      const r = data as { saved: boolean; rev: number; updated_by: string; updated_at: string; status: string };
      if (r.saved) { setSave({ k: "saved", at: r.updated_at }); dropLocal(lk); }
      else if (r.rev > next || r.updated_by !== me) { rev.current = Math.max(rev.current, r.rev); setSave({ k: "other", who: r.updated_by, at: r.updated_at }); }
    }, 1200);
    return () => clearTimeout(timer);
  }, [s, sb, t.id, matchId, version, lk, me, done]);

  const update = (f: (p: InputState) => InputState) => { dirty.current = true; setS((p) => (p ? f(p) : p)); };

  if (loadErr) return <div className="admin mi"><div className="card err">{loadErr}</div><Link href={`/${t.slug}/admin/input`}>← 경기 목록</Link></div>;
  if (!match || !s) return <div className="admin mi"><p className="muted">불러오는 중…</p></div>;

  const checks = checkInput(match, s, roster);
  const errors = checks.filter((c) => c.level === "error");
  const cur = steps[step];
  const label = { score: "스코어", goals: "득점", cards: "경고·퇴장", mom: pomLabel(t.rules), review: "검토·확정" } as const;

  if (done) {
    return (
      <div className="admin mi">
        <div className="card mi-done">
          <div className="mi-done-mark" aria-hidden>✓</div>
          <h1>{done.correction ? "정정 완료" : hadResult.current ? "바뀐 내용 없음" : "확정 완료"}</h1>
          <p className="mi-final"><b>{match.home}</b> {s.homeScore} : {s.awayScore} <b>{match.away}</b>{s.homePk !== null && ` (승부차기 ${s.homePk}:${s.awayPk})`}</p>
          <p className="muted">{when(done.at)} · {done.correction || !hadResult.current ? "순위표와 기록에 바로 반영됐습니다." : "기록이 그대로라 정정으로 남기지 않았습니다."}</p>
          {done.correction && <CorrectionDone t={t} m={{ ...match, homeScore: s.homeScore, awayScore: s.awayScore }} c={done.correction} at={done.at} />}
          <div className="mi-done-links">
            <Link className="btn" href={`/${t.slug}/sheet?match=${encodeURIComponent(match.id)}`}>경기 기록지 보기·인쇄</Link>
            <Link className="btn ghost" href={`/${t.slug}/standings`}>순위표 보기</Link>
            <Link className="btn ghost" href={`/${t.slug}/admin/input`}>다음 경기 입력</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin mi">
      <div className="mi-top">
        <Link href={`/${t.slug}/admin/input`} className="mi-back">← 경기 목록</Link>
        <SaveBadge s={save} />
      </div>
      <div className="mi-matchhead">
        <span className="muted">{match.id} · {stageLabel(match)} · {match.date.slice(5).replace("-", "/")}{match.time ? ` ${match.time}` : ""}{match.venue ? ` · ${match.venue}` : ""}</span>
        <div className="mi-vs"><b>{match.home}</b><span>vs</span><b>{match.away}</b></div>
        {hadResult.current && <span className="mi-chip done">확정된 경기 · 고치면 사유가 필요합니다</span>}
      </div>
      {notice && (
        <div className="card mi-notice">
          <p>{notice.text}</p>
          {notice.action && <button className="ghost" onClick={notice.action.run}>{notice.action.label}</button>}
        </div>
      )}
      {save.k === "other" && <div className="card mi-notice warn"><p>{save.who?.split("@")[0]} 님이 {when(save.at)}에 이 경기를 따로 입력했습니다. 한 사람만 입력해 주세요. 확정은 먼저 한 쪽만 됩니다.</p></div>}

      <nav className="mi-steps" aria-label="입력 단계">
        {steps.map((k, i) => (
          <button key={k} className={i === step ? "on" : ""} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}>
            <span className="n">{i + 1}</span>{label[k]}
          </button>
        ))}
      </nav>

      <div className="mi-body">
        {cur === "score" && <ScoreStep m={match} s={s} update={update} />}
        {cur === "goals" && <GoalsStep m={match} s={s} update={update} roster={roster} assists={t.rules.input?.assists ?? false} />}
        {cur === "cards" && <CardsStep m={match} s={s} update={update} roster={roster} />}
        {cur === "mom" && <MomStep m={match} s={s} update={update} roster={roster} label={pomLabel(t.rules)} />}
        {cur === "review" && (
          <ReviewStep sb={sb} t={t} m={match} s={s} checks={checks} roster={roster} version={version} rev={rev} hadResult={hadResult.current}
            onDone={(at, correction) => { dropLocal(lk); setDone({ at, correction }); }} onReload={load} goTo={(k) => setStep(steps.indexOf(k))} />
        )}
      </div>

      <div className="mi-nav">
        <button className="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>← 이전</button>
        {cur !== "review"
          ? <button onClick={() => setStep(step + 1)}>다음: {label[steps[step + 1]]} →</button>
          : <span className="muted">{errors.length ? `고칠 것 ${errors.length}개` : "확정할 수 있습니다"}</span>}
      </div>
    </div>
  );
}

function SaveBadge({ s }: { s: SaveState }) {
  const text = s.k === "saving" ? "저장 중…" : s.k === "saved" ? `서버에 임시 저장됨 ${when(s.at)}` : s.k === "failed" ? "서버 저장 실패 · 이 폰에 보관 중" : s.k === "other" ? "다른 운영진이 입력 중" : "입력하면 자동 임시 저장";
  return <span className={`mi-save ${s.k}`} role="status">{text}</span>;
}

// ── 1. 스코어 ──
function Num({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label: string }) {
  return (
    <div className="mi-num">
      <span className="mi-num-label">{label}</span>
      <div className="mi-num-row">
        <button type="button" aria-label={`${label} 1 빼기`} onClick={() => onChange(value === null || value <= 0 ? 0 : value - 1)}>−</button>
        <input inputMode="numeric" pattern="[0-9]*" aria-label={label} value={value ?? ""} placeholder="-"
          onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); onChange(v === "" ? null : Math.min(99, Number(v))); }} />
        <button type="button" aria-label={`${label} 1 더하기`} onClick={() => onChange((value ?? 0) + 1)}>+</button>
      </div>
    </div>
  );
}

function ScoreStep({ m, s, update }: { m: Match; s: InputState; update: (f: (p: InputState) => InputState) => void }) {
  const showPk = pkAllowed(m) && !s.forfeit && s.homeScore !== null && s.homeScore === s.awayScore;
  const setForfeit = (winner: "home" | "away" | null) =>
    update((p) => winner === null
      ? { ...p, forfeit: false, homeScore: p.originalHomeScore ?? p.homeScore, awayScore: p.originalAwayScore ?? p.awayScore, originalHomeScore: null, originalAwayScore: null }
      : { ...p, forfeit: true, originalHomeScore: p.forfeit ? p.originalHomeScore : p.homeScore, originalAwayScore: p.forfeit ? p.originalAwayScore : p.awayScore,
          homeScore: winner === "home" ? 3 : 0, awayScore: winner === "away" ? 3 : 0, homePk: null, awayPk: null });
  return (
    <div className="card">
      <h2>최종 스코어</h2>
      <p className="muted">기록지 맨 위(또는 맨 아래)의 최종 스코어부터 넣으세요. 다음 단계에서 득점자 수와 맞춰 봅니다.</p>
      <div className="mi-score-grid">
        <Num label={m.home} value={s.homeScore} onChange={(v) => update((p) => ({ ...p, homeScore: v, forfeit: false }))} />
        <span className="mi-colon">:</span>
        <Num label={m.away} value={s.awayScore} onChange={(v) => update((p) => ({ ...p, awayScore: v, forfeit: false }))} />
      </div>
      {(showPk || s.homePk !== null) && (
        <>
          <h2>승부차기{pkRequired(m, s) ? " (필수)" : " (있을 때만)"}</h2>
          <div className="mi-score-grid">
            <Num label={m.home} value={s.homePk} onChange={(v) => update((p) => ({ ...p, homePk: v }))} />
            <span className="mi-colon">:</span>
            <Num label={m.away} value={s.awayPk} onChange={(v) => update((p) => ({ ...p, awayPk: v }))} />
          </div>
          {s.homePk !== null && !pkRequired(m, s) && <button className="ghost" onClick={() => update((p) => ({ ...p, homePk: null, awayPk: null }))}>승부차기 지우기</button>}
        </>
      )}
      <details className="mi-more" open={s.forfeit}>
        <summary>몰수 경기</summary>
        <p className="muted">몰수면 공식 스코어는 3:0이 됩니다. 실제로 경기를 했다면 그 스코어는 따로 보관됩니다.</p>
        <div className="seg">
          <button className={!s.forfeit ? "on" : ""} onClick={() => setForfeit(null)}>몰수 아님</button>
          <button className={s.forfeit && s.homeScore === 3 ? "on" : ""} onClick={() => setForfeit("home")}>{m.home} 몰수승</button>
          <button className={s.forfeit && s.awayScore === 3 ? "on" : ""} onClick={() => setForfeit("away")}>{m.away} 몰수승</button>
        </div>
      </details>
    </div>
  );
}

// ── 2·3·4. 선수 입력 공통 ──
function TeamSeg({ m, value, onChange }: { m: Match; value: string; onChange: (team: string) => void }) {
  return (
    <div className="seg">
      {[m.home, m.away].map((team) => <button key={team} type="button" className={value === team ? "on" : ""} onClick={() => onChange(team)}>{team}</button>)}
    </div>
  );
}

// 배번을 넣으면 명단에서 이름을 채운다. 사람이 이름을 직접 고쳤으면 덮어쓰지 않는다.
function PlayerFields({ team, number, name, roster, onChange, numberLabel = "배번", nameLabel = "이름", listId }: {
  team: string; number: string; name: string; roster: RosterEntry[]; onChange: (number: string, name: string) => void; numberLabel?: string; nameLabel?: string; listId: string;
}) {
  const auto = useRef(name === "" || name === lookupName(roster, team, number));
  const names = [...new Set(roster.filter((r) => r.team === team).map((r) => r.name))];
  return (
    <div className="mi-player">
      <label>{numberLabel}<input inputMode="numeric" value={number} onChange={(e) => {
        const n = e.target.value.replace(/[^\dA-Za-z]/g, "").slice(0, 4);
        const found = lookupName(roster, team, n);
        onChange(n, auto.current && found ? found : auto.current && !found ? "" : name);
      }} /></label>
      <label>{nameLabel}<input value={name} list={listId} onChange={(e) => { auto.current = e.target.value === ""; onChange(number, e.target.value); }} placeholder="모르면 미상" /></label>
      <datalist id={listId}>{names.map((n) => <option key={n} value={n} />)}</datalist>
    </div>
  );
}

function GoalsStep({ m, s, update, roster, assists }: { m: Match; s: InputState; update: (f: (p: InputState) => InputState) => void; roster: RosterEntry[]; assists: boolean }) {
  const [edit, setEdit] = useState<{ i: number | null; g: InputGoal } | null>(null);
  const count = (team: string) => s.goals.filter((g) => g.team === team).length;
  const target = (team: string) => (team === m.home ? s.homeScore : s.awayScore);
  const nextTeam = () => (s.homeScore !== null && count(m.home) < s.homeScore ? m.home : s.awayScore !== null && count(m.away) < s.awayScore ? m.away : m.home);
  const commit = () => {
    if (!edit) return;
    update((p) => ({ ...p, goals: edit.i === null ? [...p.goals, edit.g] : p.goals.map((x, j) => (j === edit.i ? edit.g : x)) }));
    setEdit(null);
  };
  const scorerTeam = (g: InputGoal) => (g.ownGoal ? (g.team === m.home ? m.away : m.home) : g.team);
  return (
    <div className="card">
      <h2>득점</h2>
      <div className="mi-progress">
        {[m.home, m.away].map((team) => (
          <span key={team} className={target(team) !== null && count(team) === target(team) ? "ok" : ""}>{team} <b>{count(team)}</b>{target(team) !== null && ` / ${target(team)}골`}</span>
        ))}
      </div>
      {s.forfeit && <p className="muted">몰수 경기는 득점 기록을 비워 둬도 됩니다.</p>}
      <ol className="mi-rows">
        {s.goals.map((g, i) => (
          <li key={i}>
            <span className="mi-row-main">
              <span className="mi-min">{g.minute ? `${g.minute}'` : "–"}</span>
              <span><b>{g.number && `${g.number} `}{g.name || "(이름 없음)"}</b>{g.ownGoal && <em className="og">자책</em>}
                <span className="muted"> · {g.team}{g.assistName && ` · 도움 ${g.assistNumber ? g.assistNumber + " " : ""}${g.assistName}`}</span></span>
            </span>
            <span className="mi-row-act">
              <button className="ghost" onClick={() => setEdit({ i, g })}>고치기</button>
              <button className="ghost" onClick={() => update((p) => ({ ...p, goals: p.goals.filter((_, j) => j !== i) }))} aria-label="이 득점 지우기">지우기</button>
            </span>
          </li>
        ))}
      </ol>
      {edit ? (
        <div className="mi-form">
          <label>골을 얻은 팀</label>
          <TeamSeg m={m} value={edit.g.team} onChange={(team) => setEdit({ ...edit, g: { ...edit.g, team } })} />
          <label className="mi-check"><input type="checkbox" checked={edit.g.ownGoal} onChange={(e) => setEdit({ ...edit, g: { ...edit.g, ownGoal: e.target.checked } })} /> 자책골 (아래에는 자책한 {scorerTeam({ ...edit.g, ownGoal: true })} 선수를 적어요)</label>
          <PlayerFields key={`${edit.i}-${scorerTeam(edit.g)}`} listId="mi-goal-names" team={scorerTeam(edit.g)} number={edit.g.number} name={edit.g.name} roster={roster}
            onChange={(number, name) => setEdit({ ...edit, g: { ...edit.g, number, name } })} />
          <label>분<input inputMode="numeric" value={edit.g.minute} placeholder="예: 23, 45+2, 18:54" onChange={(e) => setEdit({ ...edit, g: { ...edit.g, minute: e.target.value.replace(/[^\d+: ]/g, "").slice(0, 6) } })} /></label>
          {!edit.g.ownGoal && (
            <details className="mi-more" open={assists || Boolean(edit.g.assistName || edit.g.assistNumber)}>
              <summary>도움 (기록지에 있을 때)</summary>
              <PlayerFields key={`a-${edit.i}-${edit.g.team}`} listId="mi-assist-names" team={edit.g.team} number={edit.g.assistNumber} name={edit.g.assistName} roster={roster}
                numberLabel="도움 배번" nameLabel="도움 이름" onChange={(assistNumber, assistName) => setEdit({ ...edit, g: { ...edit.g, assistNumber, assistName } })} />
            </details>
          )}
          <div className="mi-form-btns">
            <button className="ghost" onClick={() => setEdit(null)}>취소</button>
            <button onClick={commit}>{edit.i === null ? "이 득점 추가" : "고친 내용 저장"}</button>
          </div>
        </div>
      ) : (
        <button className="mi-add" onClick={() => setEdit({ i: null, g: emptyGoal(nextTeam()) })}>+ 득점 추가</button>
      )}
      {s.goals.length > 1 && <button className="ghost mi-sort" onClick={() => update((p) => ({ ...p, goals: [...p.goals].sort((a, b) => minuteKey(a.minute) - minuteKey(b.minute)) }))}>분 순서로 정렬</button>}
    </div>
  );
}

function CardsStep({ m, s, update, roster }: { m: Match; s: InputState; update: (f: (p: InputState) => InputState) => void; roster: RosterEntry[] }) {
  const [edit, setEdit] = useState<{ i: number | null; c: InputCard } | null>(null);
  const commit = () => {
    if (!edit) return;
    update((p) => ({ ...p, cards: edit.i === null ? [...p.cards, edit.c] : p.cards.map((x, j) => (j === edit.i ? edit.c : x)) }));
    setEdit(null);
  };
  return (
    <div className="card">
      <h2>경고·퇴장</h2>
      <p className="muted">없으면 그냥 다음으로 넘어가세요.</p>
      <ol className="mi-rows">
        {s.cards.map((c, i) => (
          <li key={i}>
            <span className="mi-row-main">
              <span className="mi-min">{c.minute ? `${c.minute}'` : "–"}</span>
              <span><i className={`mi-card ${c.card === "경고" ? "y" : "r"}`} aria-label={c.card} /> <b>{c.number && `${c.number} `}{c.name || "(이름 없음)"}</b><span className="muted"> · {c.team}</span></span>
            </span>
            <span className="mi-row-act">
              <button className="ghost" onClick={() => setEdit({ i, c })}>고치기</button>
              <button className="ghost" onClick={() => update((p) => ({ ...p, cards: p.cards.filter((_, j) => j !== i) }))}>지우기</button>
            </span>
          </li>
        ))}
      </ol>
      {edit ? (
        <div className="mi-form">
          <label>팀</label>
          <TeamSeg m={m} value={edit.c.team} onChange={(team) => setEdit({ ...edit, c: { ...edit.c, team } })} />
          <label>종류</label>
          <div className="seg">
            {(["경고", "퇴장"] as const).map((k) => <button key={k} type="button" className={edit.c.card === k ? "on" : ""} onClick={() => setEdit({ ...edit, c: { ...edit.c, card: k } })}>{k}</button>)}
          </div>
          <PlayerFields key={`${edit.i}-${edit.c.team}`} listId="mi-card-names" team={edit.c.team} number={edit.c.number} name={edit.c.name} roster={roster}
            onChange={(number, name) => setEdit({ ...edit, c: { ...edit.c, number, name } })} />
          <label>분<input inputMode="numeric" value={edit.c.minute} onChange={(e) => setEdit({ ...edit, c: { ...edit.c, minute: e.target.value.replace(/[^\d+: ]/g, "").slice(0, 6) } })} /></label>
          <div className="mi-form-btns">
            <button className="ghost" onClick={() => setEdit(null)}>취소</button>
            <button onClick={commit}>{edit.i === null ? "이 카드 추가" : "고친 내용 저장"}</button>
          </div>
        </div>
      ) : (
        <button className="mi-add" onClick={() => setEdit({ i: null, c: emptyCard(m.home) })}>+ 경고·퇴장 추가</button>
      )}
    </div>
  );
}

function MomStep({ m, s, update, roster, label }: { m: Match; s: InputState; update: (f: (p: InputState) => InputState) => void; roster: RosterEntry[]; label: string }) {
  const team = s.mom.team || m.home;
  return (
    <div className="card">
      <h2>{label}</h2>
      <p className="muted">기록지에 없으면 비워 두세요.</p>
      <TeamSeg m={m} value={team} onChange={(t2) => update((p) => ({ ...p, mom: { team: t2, number: "", name: "" } }))} />
      <PlayerFields key={team} listId="mi-mom-names" team={team} number={s.mom.number} name={s.mom.name} roster={roster}
        onChange={(number, name) => update((p) => ({ ...p, mom: { team, number, name } }))} />
      {s.mom.name && <button className="ghost" onClick={() => update((p) => ({ ...p, mom: { team: "", number: "", name: "" } }))}>{label} 지우기</button>}
      <label>메모 (선택)<textarea rows={2} value={s.note} onChange={(e) => update((p) => ({ ...p, note: e.target.value }))} placeholder="경기 특이사항" /></label>
    </div>
  );
}

// 정정 완료 화면: 공개되는 바뀐 내용과 인스타 캡션·스토리용 안내 글
function CorrectionDone({ t, m, c, at }: { t: T; m: Match; c: CorrectionResult; at: string }) {
  const [copied, setCopied] = useState(false);
  const url = typeof window === "undefined" ? undefined : `${window.location.origin}/${t.slug}/sheet?match=${encodeURIComponent(m.id)}`;
  const text = correctionNoticeText({ tournament: t.name, m, category: c.category, lines: c.lines, at, url, demo: t.isDemo });
  async function copy() {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* 막히면 글상자에서 직접 복사 */ }
  }
  return (
    <div className="mi-fixdone">
      <b>공개되는 정정 내용 · {c.category}</b>
      <ul>{c.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
      <p className="muted">경기 카드에 ‘정정됨’이 붙고, 기록지 아래에 이 내용이 남습니다. 고친 사람·내부 메모는 공개되지 않습니다.</p>
      <button className="ghost" onClick={copy}>{copied ? "복사됨" : "정정 안내 글 복사"}</button>
      <div className="mi-post"><textarea readOnly value={text} rows={Math.min(12, text.split("\n").length + 3)} onFocus={(e) => e.currentTarget.select()} /></div>
    </div>
  );
}

// ── 5. 검토·확정 ──
function ReviewStep({ sb, t, m, s, checks, roster, version, rev, hadResult, onDone, onReload, goTo }: {
  sb: SupabaseClient; t: T; m: Match; s: InputState; checks: ReturnType<typeof checkInput>; roster: RosterEntry[]; version: string | null;
  rev: React.MutableRefObject<number>; hadResult: boolean; onDone: (at: string, correction: CorrectionResult | null) => void; onReload: () => void; goTo: (k: "score" | "goals" | "cards" | "mom") => void;
}) {
  const candidates = newPlayerCandidates(m, s, roster);
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ text: string; conflict?: boolean } | null>(null);
  const errors = checks.filter((c) => c.level === "error");
  const warns = checks.filter((c) => c.level === "warn");
  const keyOf = (p: { team: string; number: string; name: string }) => `${p.team}|${p.number}|${p.name}`;
  const byTeam = (team: string) => s.goals.filter((g) => g.team === team).slice().sort((a, b) => minuteKey(a.minute) - minuteKey(b.minute));

  async function confirmIt() {
    if (errors.length || busy) return;
    setBusy(true); setErr(null);
    const payload = toPayload(s, candidates.filter((p) => pick.has(keyOf(p))));
    const { data, error } = await sb.rpc("confirm_match_draft", { t: t.id, m: m.id, p: payload, p_base: version, p_reason: reason.trim() || null, p_rev: rev.current + 1, p_category: category || null });
    setBusy(false);
    if (error) {
      const conflict = error.code === "40001" || error.message.includes("먼저 바뀌었");
      const text = conflict
        ? "이미 처리됐거나 다른 곳에서 먼저 바뀌었습니다. 같은 확정을 두 번 누른 경우일 수 있으니, 최신 기록을 다시 불러와 반영됐는지 확인해 주세요."
        : error.message.includes("수정 사유")
          ? "기록이 바뀌어 정정으로 남습니다. 아래에서 정정 사유를 골라 주세요. (아무것도 바뀌지 않았습니다)"
          : `확정하지 못했습니다 (아무것도 바뀌지 않았습니다): ${error.message}`;
      setErr({ text, conflict });
      return;
    }
    rev.current += 1;
    const r = data as { version: string; correction: CorrectionResult | null };
    sb.auth.getSession().then(({ data: d }) => {
      const token = d.session?.access_token;
      if (token) fetch("/api/revalidate", { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => {});
    });
    onDone(r.version, r.correction ?? null);
  }

  return (
    <div className="card mi-review">
      <h2>종이 기록지와 대조</h2>
      <div className="mi-sheet">
        <div className="mi-sheet-score">
          <b>{m.home}</b><span>{s.homeScore ?? "-"} : {s.awayScore ?? "-"}</span><b>{m.away}</b>
        </div>
        {s.homePk !== null && <p className="mi-sheet-sub">승부차기 {s.homePk} : {s.awayPk}</p>}
        {s.forfeit && <p className="mi-sheet-sub">몰수{s.originalHomeScore !== null ? ` (실제 경기 ${s.originalHomeScore}:${s.originalAwayScore})` : ""}</p>}
        <div className="mi-sheet-cols">
          {[m.home, m.away].map((team) => (
            <div key={team}>
              <h3>{team} 득점</h3>
              {byTeam(team).length === 0 ? <p className="muted">없음</p> : (
                <ul>{byTeam(team).map((g, i) => <li key={i}>{g.minute ? `${g.minute}' ` : ""}{g.number && `${g.number} `}{g.name}{g.ownGoal ? " (자책)" : ""}{g.assistName ? ` ← ${g.assistName}` : ""}</li>)}</ul>
              )}
            </div>
          ))}
        </div>
        <h3>경고·퇴장</h3>
        {s.cards.length === 0 ? <p className="muted">없음</p> : (
          <ul>{s.cards.slice().sort((a, b) => minuteKey(a.minute) - minuteKey(b.minute)).map((c, i) => <li key={i}><i className={`mi-card ${c.card === "경고" ? "y" : "r"}`} aria-label={c.card} /> {c.minute ? `${c.minute}' ` : ""}{c.team} {c.number && `${c.number} `}{c.name}</li>)}</ul>
        )}
        <h3>{pomLabel(t.rules)}</h3>
        <p>{s.mom.name ? `${s.mom.team} ${s.mom.number ? s.mom.number + " " : ""}${s.mom.name}` : <span className="muted">없음</span>}</p>
        {s.note && <><h3>메모</h3><p>{s.note}</p></>}
      </div>

      {errors.length > 0 && (
        <div className="mi-checks err">
          <b>확정 전에 고칠 것</b>
          <ul>{errors.map((c, i) => <li key={i}>{c.text}</li>)}</ul>
          <div className="row">
            {errors.some((c) => c.text.includes("스코어") || c.text.includes("승부차기") || c.text.includes("몰수")) && <button className="ghost" onClick={() => goTo("score")}>스코어로</button>}
            {errors.some((c) => c.text.includes("득점")) && <button className="ghost" onClick={() => goTo("goals")}>득점으로</button>}
          </div>
        </div>
      )}
      {warns.length > 0 && (
        <div className="mi-checks warn">
          <b>종이와 한 번 더 확인</b>
          <ul>{warns.map((c, i) => <li key={i}>{c.text}</li>)}</ul>
        </div>
      )}

      {candidates.length > 0 && (
        <div className="mi-new">
          <b>선수 명단에 없는 이름</b>
          <p className="muted">같은 사람인데 표기만 다르면 체크하지 말고 이름을 명단과 같게 고쳐 주세요. 체크한 사람만 명단에 추가됩니다.</p>
          {candidates.map((p) => (
            <label key={keyOf(p)} className="mi-check">
              <input type="checkbox" checked={pick.has(keyOf(p))} onChange={(e) => setPick((prev) => { const n = new Set(prev); if (e.target.checked) n.add(keyOf(p)); else n.delete(keyOf(p)); return n; })} />
              {p.team} {p.number && `${p.number}번 `}{p.name}
            </label>
          ))}
        </div>
      )}

      {hadResult && (
        <div className="mi-fix">
          <b>정정 사유</b>
          <p className="muted">확정된 경기라 기록이 바뀌면 정정으로 공개됩니다(경기·바뀐 내용·사유·날짜). 바뀐 게 없으면 고르지 않아도 됩니다.</p>
          <div className="mi-fix-cats" role="radiogroup" aria-label="정정 사유">
            {CORRECTION_CATEGORIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={category === c} className={category === c ? "on" : ""} onClick={() => setCategory(category === c ? "" : c)}>{c}</button>
            ))}
          </div>
          <label>내부 메모 (운영진만 봄)<input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="예: 6R 기록지 대조, FC○○ 문의" /></label>
        </div>
      )}
      <button className="mi-confirm" disabled={errors.length > 0 || busy} onClick={confirmIt}>
        {busy ? "확정 중…" : !hadResult ? "확정하고 공개" : category ? "정정 확정" : "다시 확정"}
      </button>
      <p className="muted">확정하면 순위표·기록에 바로 반영됩니다. 나중에 고쳐도 변경 전후 값이 이력에 남습니다.</p>
      {err && (
        <div className="mi-checks err">
          <p>{err.text}</p>
          {err.conflict && <button className="ghost" onClick={onReload}>최신 기록 다시 불러오기</button>}
        </div>
      )}
    </div>
  );
}
