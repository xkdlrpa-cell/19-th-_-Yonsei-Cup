import type { TournamentMeta } from "@/lib/tournaments";

// 점검용 대회(/test)를 열었을 때 실제 기록으로 오해하지 않도록 맨 위에 띄운다
export default function TestBanner({ meta }: { meta: TournamentMeta }) {
  if (meta.id !== "test") return null;
  return <div className="testbar">점검용 대회 화면입니다 ({meta.name}). 실제 대회 기록이 아닙니다.</div>;
}
