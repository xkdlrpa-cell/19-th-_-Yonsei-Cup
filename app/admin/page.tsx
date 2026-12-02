import PlatformChrome from "../PlatformChrome";
import AdminApp from "./AdminApp";

// 플랫폼 운영진 화면: 로그인한 계정이 고칠 수 있는 모든 대회
export default function AdminPage() {
  return <PlatformChrome><AdminApp /></PlatformChrome>;
}
