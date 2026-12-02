// 기록지에서 일부 글자를 못 읽은 이름("박재?")은 추측하지 않고, 읽은 부분만 보여 주며 확인 중이라고 표시한다
export default function PlayerName({ name }: { name: string }) {
  if (!name.includes("?")) return <b>{name}</b>;
  return <><b>{name.replace(/\?+/g, "○")}</b> <span className="unconfirmed">이름 확인 중</span></>;
}
