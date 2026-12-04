import { resolveTournament } from "@/lib/access";
import type { SlugParams } from "../../context";
import InputApp from "./InputApp";

// 모바일 결과 입력: 경기 목록 (/yonsei-19/admin/input)
export const dynamic = "force-dynamic";
export default async function InputListPage({ params }: SlugParams) {
  const r = await resolveTournament((await params).slug);
  if (!r) return null; // 비공개 대회는 레이아웃이 로그인 화면을 보여 준다
  const m = r.meta;
  return <InputApp tournament={{ id: m.id, slug: m.slug, name: m.name, rules: m.rules, isDemo: m.isDemo }} />;
}
