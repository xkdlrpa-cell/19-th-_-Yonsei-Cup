import { notFound } from "next/navigation";
import { getTournament } from "@/lib/data";
import { getTournamentMeta } from "@/lib/tournaments";

export type SlugParams = { params: Promise<{ slug: string }> };

// 주소의 대회 이름 → 대회 정보 + 경기 데이터. 없는 대회면 404.
export async function loadTournamentPage({ params }: SlugParams) {
  const meta = await getTournamentMeta((await params).slug);
  if (!meta) notFound();
  return { meta, t: await getTournament(meta.id) };
}
