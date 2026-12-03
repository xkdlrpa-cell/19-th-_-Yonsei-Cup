// 대회 묶음: 한 단체의 여러 대회(예: S·A·B·L 리그)를 한 주소에 모은다. 각 대회는 자기 주소로 열린다.
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SITE_DATA_TAG, SITE_REVALIDATE } from "./cache-config";
import { parseBranding, type Branding } from "./branding";
import { supabaseConfigured } from "./supabase";
import { metaFromRow, SLUG_RE, type TournamentMeta } from "./tournaments";

export interface CollectionMeta {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  branding: Branding;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const fromRow = (r: any): CollectionMeta => ({
  id: r.id, slug: r.slug, name: r.name, description: r.description ?? null, branding: parseBranding(r.branding, null),
});

const anon = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });

// CSV 모드: data/<폴더>/collection.json 이 있으면 묶음 하나. 대회 tournament.json의 collection 값이 그 id
function csvDirs(file: string) {
  const root = path.join(process.cwd(), "data");
  return fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, file))).map((d) => ({ d, json: JSON.parse(fs.readFileSync(path.join(root, d, file), "utf8")) }));
}

const byOrder = (a: TournamentMeta, b: TournamentMeta) =>
  (a.collectionOrder ?? 99) - (b.collectionOrder ?? 99) || a.name.localeCompare(b.name, "ko");

export interface CollectionPage { collection: CollectionMeta; members: TournamentMeta[] }

export const getCollection = cache(async (slug: string): Promise<CollectionPage | null> => {
  if (!SLUG_RE.test(slug)) return null;
  if (!supabaseConfigured()) {
    const c = csvDirs("collection.json").find((x) => x.json.slug === slug);
    if (!c) return null;
    const collection = fromRow({ ...c.json, id: c.json.id ?? c.d });
    const members = csvDirs("tournament.json").map((x) => metaFromRow({ ...x.json, id: x.d })).filter((m) => m.collectionId === collection.id);
    return { collection, members: members.sort(byOrder) };
  }
  return cachedCollection(slug);
});

// DB에서 묶음 하나와 그 대회들을 읽는다. 어떤 접속(익명 / 로그인한 열람자)으로 읽을지는 부르는 쪽이 정한다.
// 보이는 범위는 DB 권한(collection_visible·tournament_visible)이 정한다
export async function queryCollection(db: SupabaseClient, slug: string): Promise<CollectionPage | null> {
  const { data, error } = await db.from("collections").select("*").eq("slug", slug).maybeSingle();
  if (error) throw new Error(`Supabase 조회 실패: ${error.message}`);
  if (!data) return null;
  const { data: ts, error: e2 } = await db.from("tournaments").select("*").eq("collection_id", data.id);
  if (e2) throw new Error(`Supabase 조회 실패: ${e2.message}`);
  return { collection: fromRow(data), members: ts.map(metaFromRow).sort(byOrder) };
}

export async function queryCollectionById(db: SupabaseClient, id: string): Promise<CollectionPage | null> {
  const { data, error } = await db.from("collections").select("slug").eq("id", id).maybeSingle();
  if (error) throw new Error(`Supabase 조회 실패: ${error.message}`);
  return data ? queryCollection(db, data.slug) : null;
}

// 공개 화면용(익명 접속)만 서버에 보관한다. 비공개 묶음은 보관하지 않는다 (lib/access.ts)
const cachedCollection = unstable_cache((slug: string) => queryCollection(anon(), slug), ["collection"], { tags: [SITE_DATA_TAG], revalidate: SITE_REVALIDATE });

// 대회 화면 위 띠: 같은 묶음의 다른 대회로 가는 길
export const getCollectionOf = cache(async (m: TournamentMeta): Promise<CollectionPage | null> => {
  if (!m.collectionId) return null;
  if (!supabaseConfigured()) {
    const c = csvDirs("collection.json").find((x) => (x.json.id ?? x.d) === m.collectionId);
    return c ? getCollection(c.json.slug) : null;
  }
  return cachedCollectionById(m.collectionId);
});

const cachedCollectionById = unstable_cache((id: string) => queryCollectionById(anon(), id), ["collection-by-id"], { tags: [SITE_DATA_TAG], revalidate: SITE_REVALIDATE });
