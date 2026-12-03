import Link from "next/link";

// 대회 화면 안에서 없는 항목을 열었을 때 (예: 조별리그가 없는 대회의 대진표)
export default function NotFound() {
  return (
    <div className="t-empty" style={{ marginTop: 24 }}>
      <p>찾는 화면이 없습니다.</p>
      <p><Link href="/">처음으로</Link></p>
    </div>
  );
}
