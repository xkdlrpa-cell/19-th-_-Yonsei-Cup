// "숭실대 SSC"처럼 학교 + 팀명인 이름은 두 부분으로 나눠 둔다.
// 기본 화면은 한 줄 그대로 보이고, matchday 톤에서는 학교(작게) / 팀명(굵게) 두 줄이 된다.
const SPLIT = /^(\S+대)\s+(.+)$/;

export default function TeamName({ name }: { name: string }) {
  const m = SPLIT.exec(name);
  if (!m) return <>{name}</>;
  return <><span className="t-school">{m[1]}</span> <span className="t-name">{m[2]}</span></>;
}
