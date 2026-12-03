import TestBanner from "../../TestBanner";
import { loadTournamentPage, type SlugParams } from "../context";
import ScheduleList from "../ScheduleList";

export const revalidate = 60; // 미리 만들어 둔 화면을 바로 보여 준다. 운영진 저장 시 즉시, 그 밖엔 최대 60초마다 새로 만든다 (lib/cache-config.ts)

export default async function SchedulePage(props: SlugParams) {
  const { meta, t } = await loadTournamentPage(props);
  const played = t.matches.filter((m) => m.homeScore !== null).length;
  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head"><h1>{meta.rules.format === "league" ? "라운드별 결과" : "일정·결과"}</h1>
        <p>{played === t.matches.length ? `${played}경기 결과가 모두 나왔습니다.` : `전체 ${t.matches.length}경기 중 ${played}경기 결과가 나왔습니다.`} 경기 카드에 득점자가 함께 나옵니다.</p></div>
      <ScheduleList t={t} rules={meta.rules} />
    </>
  );
}
