// 경기일 결과 카드 이미지 (인스타 세로 1080×1350). ?page=2 처럼 여러 장.
// 권한: 대회 화면과 같다. 비공개 대회는 로그인 쿠키 계정이 볼 수 있을 때만 그린다(안 보이면 404).
// 정정 전 그림이 남지 않게 캐시하지 않고, 그림 아래에 만든 시각을 적는다.
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { loadTournamentData, resolveTournament } from "@/lib/access";
import { CARD, cardBlocks, paginate, type CardBlock } from "@/lib/day-card";
import { pomLabel } from "@/lib/league";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

let fonts: Promise<[Buffer, Buffer]> | null = null;
const loadFonts = () => (fonts ??= Promise.all([
  readFile(join(process.cwd(), "assets/fonts/Pretendard-Bold.otf")),
  readFile(join(process.cwd(), "assets/fonts/Pretendard-Medium.otf")),
]));

export async function GET(req: Request, { params }: { params: Promise<{ slug: string; date: string }> }) {
  const { slug, date } = await params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return new Response("날짜 형식이 아닙니다", { status: 400 });
  const r = await resolveTournament(slug);
  if (!r) return new Response("없는 대회이거나 볼 권한이 없습니다", { status: 404 });
  const t = await loadTournamentData(r.meta.id, r.private);
  const pages = paginate(cardBlocks(t.matches.filter((m) => m.date === date), t.goals));
  const n = Math.max(1, Number(new URL(req.url).searchParams.get("page") ?? 1) | 0);
  if (!pages.length || n > pages.length) return new Response("이 날짜에 확정된 경기가 없습니다", { status: 404 });

  const [bold, medium] = await loadFonts();
  const b = r.meta.branding;
  const day = t.matches.find((m) => m.date === date)!;
  const title = day.stageType === "league" && day.round ? `${day.round}라운드 결과` : "경기 결과";
  const made = new Date().toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
  const pom = pomLabel(r.meta.rules);
  const kicker = r.meta.short ? [...new Set([r.meta.series, r.meta.short].filter(Boolean))].join(" ") : r.meta.name;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: b.primary, color: "#fff", padding: "64px 64px 44px", fontFamily: "P" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 28, color: b.accent, fontWeight: 700, letterSpacing: 1 }}>{kicker}</div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", marginTop: 6 }}>
            <div style={{ fontSize: 64, fontWeight: 700, letterSpacing: -2 }}>{title}</div>
            <div style={{ fontSize: 30, fontWeight: 500, opacity: 0.75 }}>{`${date.replaceAll("-", ".")}${pages.length > 1 ? `  ${n}/${pages.length}` : ""}`}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 36, flexGrow: 1 }}>
          {pages[n - 1].map((x) => <Block key={x.match.id} x={x} accent={b.accent} pom={pom} />)}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22, fontWeight: 500, opacity: 0.55 }}>
          <div>{r.meta.isDemo ? `DEMO · 시연용 데이터, 공식 기록 아님 · ${made} 생성` : `확정 기록 기준 · ${made} 생성`}</div>
          <div>Roundlog</div>
        </div>
      </div>
    ),
    {
      width: CARD.width, height: CARD.height,
      fonts: [{ name: "P", data: bold, weight: 700, style: "normal" }, { name: "P", data: medium, weight: 500, style: "normal" }],
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}

function Block({ x, accent, pom }: { x: CardBlock; accent: string; pom: string }) {
  const m = x.match;
  const team = (name: string, align: "flex-start" | "flex-end") => (
    <div style={{ display: "flex", width: 330, justifyContent: align, textAlign: align === "flex-start" ? "left" : "right", fontSize: 36, fontWeight: 700, lineHeight: 1.2 }}>{name}</div>
  );
  const lines = (ls: string[], align: "flex-start" | "flex-end") => (
    <div style={{ display: "flex", flexDirection: "column", width: 420, alignItems: align, fontSize: 25, fontWeight: 500, opacity: 0.85, lineHeight: 1.44 }}>
      {ls.map((l, i) => <div key={i}>{l}</div>)}
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", background: "rgba(255,255,255,0.07)", border: "1px solid rgba(255,255,255,0.14)", borderRadius: 20, padding: "26px 32px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        {team(m.home, "flex-start")}
        <div style={{ display: "flex", fontSize: 72, fontWeight: 700, letterSpacing: -1 }}>{`${m.homeScore} : ${m.awayScore}`}</div>
        {team(m.away, "flex-end")}
      </div>
      {(m.forfeit || m.homePk !== null) && (
        <div style={{ display: "flex", justifyContent: "center", fontSize: 24, color: accent, marginTop: 4 }}>{m.forfeit ? "몰수" : `승부차기 ${m.homePk} : ${m.awayPk}`}</div>
      )}
      {(x.home.length > 0 || x.away.length > 0) && (
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14 }}>
          {lines(x.home, "flex-start")}
          {lines(x.away, "flex-end")}
        </div>
      )}
      {x.mom && <div style={{ display: "flex", marginTop: 14, fontSize: 25, fontWeight: 700, color: accent }}>{`${pom} ${x.mom}`}</div>}
    </div>
  );
}
