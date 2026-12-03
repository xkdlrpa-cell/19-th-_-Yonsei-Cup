import Link from "next/link";
import TestBanner from "../../TestBanner";
import { loadTournamentPage, type SlugParams } from "../context";
import ScheduleList from "../ScheduleList";

export const dynamic = "force-dynamic"; // 비공개 대회는 로그인 쿠키로 권한을 확인하므로 요청마다 그린다. 공개 대회 DB 결과는 서버 보관본(lib/data.ts)에서 바로 가져온다

export default async function SchedulePage(props: SlugParams) {
  const { meta, t } = await loadTournamentPage(props);
  const played = t.matches.filter((m) => m.homeScore !== null).length;
  return (
    <>
      <TestBanner meta={meta} />
      <div className="page-head"><h1>{meta.rules.format === "league" ? "라운드별 결과" : "일정·결과"}</h1>
        <p>{played === t.matches.length ? `${played}경기 결과가 모두 나왔습니다.` : `전체 ${t.matches.length}경기 중 ${played}경기 결과가 나왔습니다.`} 경기 카드에 득점자가 함께 나옵니다. <Link href={`/${meta.slug}/sheet`}>경기 기록지 인쇄</Link></p></div>
      <ScheduleList t={t} rules={meta.rules} slug={meta.slug} />
    </>
  );
}
