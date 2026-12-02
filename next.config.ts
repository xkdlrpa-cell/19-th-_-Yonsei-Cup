import type { NextConfig } from "next";

// 대회별 주소로 바뀌기 전 링크(카톡 등에 이미 공유됨)를 19회 주소로 영구 이동시킨다.
// ?t=test 로 열던 점검용 대회는 /test/... 로 보낸다.
const DEFAULT_SLUG = process.env.NEXT_PUBLIC_DEFAULT_SLUG ?? "yonsei-19";
const OLD_PAGES = ["standings", "bracket", "scorers"];

const nextConfig: NextConfig = {
  async redirects() {
    return OLD_PAGES.flatMap((p) => [
      { source: `/${p}`, has: [{ type: "query" as const, key: "t", value: "test" }], destination: `/test/${p}`, permanent: true },
      { source: `/${p}`, destination: `/${DEFAULT_SLUG}/${p}`, permanent: true },
    ]);
  },
};

export default nextConfig;
