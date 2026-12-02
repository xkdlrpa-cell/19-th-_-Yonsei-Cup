// 플랫폼(여러 대회를 담는 사이트) 자체의 이름. 이름이 정해지면 여기만 바꾼다.
export const PLATFORM = {
  name: "대학 축구대회 기록실", // 임시 이름
  tagline: "대학 축구대회 일정·결과·순위를 한곳에서",
};

// 대회 주소가 생기기 전 링크(/standings 등)가 향할 대회
export const DEFAULT_SLUG = process.env.NEXT_PUBLIC_DEFAULT_SLUG ?? "yonsei-19";
