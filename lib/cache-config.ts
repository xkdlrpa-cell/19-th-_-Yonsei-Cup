// 공개 화면 캐시 설정. 페이지(ISR)와 DB 조회 캐시가 같은 값을 쓴다.
export const SITE_DATA_TAG = "site-data";
export const SITE_REVALIDATE = 60; // 초. 운영진 화면 저장은 즉시, 그 밖의 DB 직접 수정은 이 시간 안에 반영
