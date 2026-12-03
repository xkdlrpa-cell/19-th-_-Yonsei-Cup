// 플랫폼(여러 대회를 담는 사이트) 자체의 이름. 이름이 정해지면 여기만 바꾼다.
export const PLATFORM = {
  name: "Roundlog", // 영문 표기 (헤더 로고·탭 제목)
  nameKo: "라운드로그", // 한글 표기 (설명 문장)
  tagline: "대학 축구대회 일정·결과·순위를 한곳에서", // 대회 목록 머리말
  intro: "연세배에서 시작한 아마추어 대회 운영·기록 플랫폼", // 바닥글·검색 설명
  // 도입 문의 연락처. 저장소가 공개라 번호·메일은 코드에 적지 않고 배포 환경변수로 넣는다 (없으면 '준비 중')
  phone: process.env.NEXT_PUBLIC_CONTACT_PHONE ?? null, // 예: 010-0000-0000
  contact: process.env.NEXT_PUBLIC_CONTACT ?? null, // 메일 주소 또는 문의 링크 (선택)
};

// 대회 주소가 생기기 전 링크(/standings 등)가 향할 대회
export const DEFAULT_SLUG = process.env.NEXT_PUBLIC_DEFAULT_SLUG ?? "yonsei-19";
