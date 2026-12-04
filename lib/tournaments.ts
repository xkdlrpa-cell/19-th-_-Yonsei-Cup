// 대회 목록과 대회 정보(주소 이름·규칙·브랜딩). 경기 데이터는 lib/data.ts.
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { SITE_DATA_TAG, SITE_REVALIDATE } from "./cache-config";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseRules, type TournamentRules } from "./tournament-rules";
import { parseBranding, type Branding } from "./branding";
import { supabaseConfigured } from "./supabase";

export type TournamentStatus = "준비" | "진행" | "종료";

export interface TournamentMeta {
  id: string; // DB 키 ('19'). 경기·팀 데이터가 이 값으로 묶여 있다
  slug: string; // 주소 이름 ('yonsei-19')
  name: string;
  series: string | null;
  edition: number | null;
  organizer: string | null;
  venue: string | null;
  startDate: string | null;
  endDate: string | null;
  status: TournamentStatus;
  listed: boolean;
  rules: TournamentRules;
  branding: Branding;
  collectionId: string | null; // 대회 묶음(lib/collections.ts). 없으면 혼자 있는 대회
  collectionOrder: number | null;
  isDemo: boolean; // 시연용 대회(원본에서 복사, 공식 기록 아님)
  short: string | null; // 묶음 안에서 부르는 짧은 이름 ("S리그"). 없으면 series
}

export const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

/* eslint-disable @typescript-eslint/no-explicit-any */
export function metaFromRow(r: any): TournamentMeta {
  const organizer = r.organizer ?? null;
  return {
    id: r.id, slug: r.slug ?? r.id, name: r.name,
    series: r.series ?? null, edition: r.edition ?? null, organizer, venue: r.venue ?? null,
    startDate: r.start_date ?? r.startDate ?? null, endDate: r.end_date ?? r.endDate ?? null,
    status: (["준비", "진행", "종료"].includes(r.status) ? r.status : "준비") as TournamentStatus,
    listed: r.listed ?? true,
    rules: parseRules(r.rules),
    branding: parseBranding(r.branding, organizer),
    collectionId: r.collection_id ?? r.collection ?? null,
    collectionOrder: r.collection_order ?? r.collectionOrder ?? null,
    short: r.series ?? null,
    isDemo: r.is_demo === true,
  };
}

const anon = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

// CSV 모드: data/<id>/tournament.json 이 있는 폴더가 대회 하나
function csvMetas(): TournamentMeta[] {
  const root = path.join(process.cwd(), "data");
  return fs.readdirSync(root)
    .filter((d) => fs.existsSync(path.join(root, d, "tournament.json")))
    .map((d) => metaFromRow(JSON.parse(fs.readFileSync(path.join(root, d, "tournament.json"), "utf8"))));
}

// 한 요청 안에서 레이아웃·페이지가 같이 불러도 한 번만 읽는다
export const getTournamentMeta = cache(async (slug: string): Promise<TournamentMeta | null> => {
  if (!SLUG_RE.test(slug)) return null;
  if (!supabaseConfigured()) return csvMetas().find((m) => m.slug === slug) ?? null;
  return cachedMetaFromDb(slug);
});

// 대회 정보도 서버에 잠깐 보관한다 (lib/data.ts와 같은 태그·시간)
const cachedMetaFromDb = unstable_cache((slug: string) => queryMetaBySlug(anon(), slug), ["tournament-meta"], { tags: [SITE_DATA_TAG], revalidate: SITE_REVALIDATE });

// 주소 이름으로 대회 정보를 읽는다. 익명 접속이면 공개 대회만, 로그인한 열람자·운영진 접속이면 권한 있는 비공개 대회까지 (DB 권한이 정함)
export async function queryMetaBySlug(db: SupabaseClient, slug: string): Promise<TournamentMeta | null> {
  const { data, error } = await db.from("tournaments").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error(`Supabase 조회 실패: ${error.message}`);
  return data ? metaFromRow(data) : null;
}

const order = (a: TournamentMeta, b: TournamentMeta) =>
  (b.startDate ?? "").localeCompare(a.startDate ?? "") || a.name.localeCompare(b.name, "ko");

// 플랫폼 홈의 대회 목록 (listed = true인 공개 대회만)
export async function listTournaments(): Promise<TournamentMeta[]> {
  if (!supabaseConfigured()) return csvMetas().filter((m) => m.listed).sort(order);
  return cachedListFromDb();
}

const cachedListFromDb = unstable_cache(async (): Promise<TournamentMeta[]> => {
  const { data, error } = await anon().from("tournaments").select("*").eq("listed", true);
  if (error) throw new Error(`Supabase 조회 실패: ${error.message}`);
  return data.map(metaFromRow).sort(order);
}, ["tournament-list"], { tags: [SITE_DATA_TAG], revalidate: SITE_REVALIDATE });
