// 메뉴를 누르면 서버에서 새 결과를 받아오는 동안 바로 보여 주는 자리. 이게 있어야 누른 즉시 화면과 메뉴 표시가 바뀐다.
export default function Loading() {
  return (
    <div className="page-loading" role="status" aria-live="polite">
      <span className="sr-only">불러오는 중</span>
      <div className="sk sk-title" />
      <div className="sk sk-line" />
      <div className="sk sk-card" />
      <div className="sk sk-card" />
    </div>
  );
}
