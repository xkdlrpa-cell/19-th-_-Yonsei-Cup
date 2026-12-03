import AdminApp from "../../admin/AdminApp";
import { resolveTournament } from "@/lib/access";
import type { SlugParams } from "../context";

// 대회 운영진 화면: /yonsei-19/admin → 그 대회를 먼저 고른 상태로 연다
export const dynamic = "force-dynamic";
export default async function TournamentAdminPage({ params }: SlugParams) {
  // 비공개 대회는 로그인 전엔 안 보이므로, 그때는 대회를 고르지 않은 채 로그인 화면부터 연다
  const r = await resolveTournament((await params).slug);
  return <AdminApp initialTournament={r?.meta.id} />;
}
