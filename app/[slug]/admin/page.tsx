import { notFound } from "next/navigation";
import AdminApp from "../../admin/AdminApp";
import { getTournamentMeta } from "@/lib/tournaments";
import type { SlugParams } from "../context";

// 대회 운영진 화면: /yonsei-19/admin → 그 대회를 먼저 고른 상태로 연다
export default async function TournamentAdminPage({ params }: SlugParams) {
  const meta = await getTournamentMeta((await params).slug);
  if (!meta) notFound();
  return <AdminApp initialTournament={meta.id} />;
}
