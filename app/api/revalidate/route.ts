import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@supabase/supabase-js";
import { SITE_DATA_TAG } from "@/lib/cache-config";

// 운영진 화면에서 저장한 직후 부른다. 공개 화면 캐시를 비워 다음 방문부터 새 결과를 보여 준다.
// 로그인한 계정(Supabase 접속 토큰)만 부를 수 있다. 실제 쓰기 권한은 여전히 DB(RLS)가 막는다.
export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!token || !url || !key) return Response.json({ ok: false }, { status: 401 });
  const { data, error } = await createClient(url, key, { auth: { persistSession: false } }).auth.getUser(token);
  if (error || !data.user) return Response.json({ ok: false }, { status: 401 });
  revalidateTag(SITE_DATA_TAG, { expire: 0 });
  revalidatePath("/", "layout");
  return Response.json({ ok: true });
}
