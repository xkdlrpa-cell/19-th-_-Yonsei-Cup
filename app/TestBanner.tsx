import type { TournamentMeta } from "@/lib/tournaments";

// 점검용 대회(/test)·시연용 대회를 열었을 때 실제 기록으로 오해하지 않도록 맨 위에 띄운다
export default function TestBanner({ meta }: { meta: TournamentMeta }) {
  if (meta.isDemo) return <div className="testbar">시연용 데이터 · 공식 기록 아님. 공개 자료를 복사해 입력·정정을 보여 주는 화면이라, 여기서 입력하거나 고친 내용은 실제 기록과 관계없습니다.</div>;
  if (meta.id !== "test") return null;
  return <div className="testbar">점검용 대회 화면입니다 ({meta.name}). 실제 대회 기록이 아닙니다.</div>;
}
