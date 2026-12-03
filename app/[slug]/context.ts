import { notFound } from "next/navigation";
import { loadTournamentData, resolveTournament } from "@/lib/access";

export type SlugParams = { params: Promise<{ slug: string }> };

// 주소의 대회 이름 → 대회 정보 + 경기 데이터. 공개 대회는 서버 보관본, 비공개 대회는 로그인한 계정 권한으로 읽는다.
// 안 보이면 404 (레이아웃이 비공개 대회 로그인 안내를 대신 보여 준다)
export async function loadTournamentPage({ params }: SlugParams) {
  const r = await resolveTournament((await params).slug);
  if (!r) notFound();
  return { meta: r.meta, t: await loadTournamentData(r.meta.id, r.private), isPrivate: r.private };
}
