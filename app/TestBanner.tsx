// 점검용 대회(?t=test)를 열었을 때 실제 기록으로 오해하지 않도록 맨 위에 띄운다
export default function TestBanner({ id, name }: { id: string; name: string }) {
  if (id === (process.env.NEXT_PUBLIC_TOURNAMENT_ID ?? "19")) return null;
  return <div className="testbar">점검용 대회 화면입니다 ({name}). 실제 대회 기록이 아닙니다.</div>;
}
