import { resolveTournament } from "@/lib/access";
import InputApp from "../InputApp";

// 모바일 결과 입력: 경기 한 개 (/yonsei-19/admin/input/GS1-1)
export const dynamic = "force-dynamic";
export default async function InputMatchPage({ params }: { params: Promise<{ slug: string; match: string }> }) {
  const { slug, match } = await params;
  const r = await resolveTournament(slug);
  if (!r) return null;
  const m = r.meta;
  return <InputApp tournament={{ id: m.id, slug: m.slug, name: m.name, rules: m.rules, isDemo: m.isDemo }} matchId={decodeURIComponent(match)} />;
}
