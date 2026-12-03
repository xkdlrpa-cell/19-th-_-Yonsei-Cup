import type { NextConfig } from "next";

// 대회별 주소로 바뀌기 전 링크(카톡 등에 이미 공유됨)를 19회 주소로 영구 이동시킨다.
// ?t=test 로 열던 점검용 대회는 /test/... 로 보낸다.
const DEFAULT_SLUG = process.env.NEXT_PUBLIC_DEFAULT_SLUG ?? "yonsei-19";
const OLD_PAGES = ["standings", "bracket", "scorers"];

const nextConfig: NextConfig = {
  // 결과 카드 이미지가 읽는 글꼴 파일을 배포 묶음에 넣는다
  outputFileTracingIncludes: { "/[slug]/card/day/[date]": ["./assets/fonts/*.otf"] },
  async redirects() {
    return [
      ...OLD_PAGES.flatMap((p) => [
        { source: `/${p}`, has: [{ type: "query" as const, key: "t", value: "test" }], destination: `/test/${p}`, permanent: true },
        { source: `/${p}`, destination: `/${DEFAULT_SLUG}/${p}`, permanent: true },
      ]),
      // '득점 기록' 화면은 '기록' 화면의 선수 기록 탭으로 합쳤다 (2026-12-02). 메뉴 구성이 또 바뀔 수 있어 임시 이동.
      { source: "/:slug/scorers", destination: "/:slug/records?tab=player", permanent: false },
    ];
  },
};

export default nextConfig;
