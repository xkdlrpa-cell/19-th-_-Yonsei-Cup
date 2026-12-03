// 주소 이름 → 대회(또는 묶음) 정보와 데이터. 공개 대회는 서버 보관본(익명 접속)을 쓰고,
// 공개가 아니면 로그인 쿠키의 계정으로 DB를 다시 읽는다. 그 계정이 열람자·운영진으로 등록된 비공개 대회만 보인다 (DB 권한).
// 비공개 대회의 결과는 서버에 보관하지 않는다 (다른 사람에게 보관본이 나가지 않게).
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getTournamentMeta, queryMetaBySlug, SLUG_RE, type TournamentMeta } from "./tournaments";
import { getCollection, getCollectionOf, queryCollection, queryCollectionById, type CollectionPage } from "./collections";
import { getTournament } from "./data";
import { fetchTournamentFromSupabase, supabaseConfigured } from "./supabase";
import { SESSION_COOKIE } from "./session-cookie";
import type { Tournament } from "./types";

// 로그인 쿠키가 있으면 그 계정 권한으로 읽는 접속. 없으면 null
export const viewerClient = cache(async (): Promise<SupabaseClient | null> => {
  if (!supabaseConfigured()) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
});

export const hasSessionCookie = async () => Boolean((await cookies()).get(SESSION_COOKIE)?.value);

// 토큰이 만료됐거나 권한이 없으면 '안 보임'으로 다룬다 (화면에서 로그인 안내)
async function quiet<T>(f: () => Promise<T>): Promise<T | null> {
  try { return await f(); } catch { return null; }
}

export interface Resolved { meta: TournamentMeta; private: boolean }

export const resolveTournament = cache(async (slug: string): Promise<Resolved | null> => {
  if (!SLUG_RE.test(slug)) return null;
  const pub = await getTournamentMeta(slug);
  if (pub) return { meta: pub, private: false };
  const db = await viewerClient();
  if (!db) return null;
  const meta = await quiet(() => queryMetaBySlug(db, slug));
  return meta ? { meta, private: true } : null;
});

export const loadTournamentData = cache(async (id: string, isPrivate: boolean): Promise<Tournament> => {
  if (!isPrivate) return getTournament(id);
  const db = await viewerClient();
  if (!db) throw new Error("로그인이 필요합니다");
  return fetchTournamentFromSupabase(id, db);
});

// privateIds: 이 계정이라서 보이는(공개가 아닌) 리그. 이 리그들의 데이터는 그 계정으로 읽는다
export const resolveCollection = cache(async (slug: string): Promise<{ page: CollectionPage; privateIds: string[] } | null> => {
  if (!SLUG_RE.test(slug)) return null;
  const pub = await getCollection(slug);
  const db = await viewerClient();
  if (db) {
    const mine = await quiet(() => queryCollection(db, slug));
    if (mine) {
      const pubIds = new Set(pub?.members.map((m) => m.id) ?? []);
      return { page: mine, privateIds: mine.members.filter((m) => !pubIds.has(m.id)).map((m) => m.id) };
    }
  }
  return pub ? { page: pub, privateIds: [] } : null;
});

export const resolveCollectionOf = cache(async (r: Resolved): Promise<CollectionPage | null> => {
  if (!r.meta.collectionId) return null;
  if (!r.private) return getCollectionOf(r.meta);
  const db = await viewerClient();
  return db ? quiet(() => queryCollectionById(db, r.meta.collectionId!)) : null;
});
