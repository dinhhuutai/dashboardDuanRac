// Layout trang quản trị module 20 "Nhân sự (HRM)" — CHỈ admin module 20 (App.js: RequireModule needRoles={["admin"]}).
// Dùng chung khung + khởi động + thông báo với giao diện nhân viên, chỉ khác menu (Tổng quan · Người duyệt từng cấp).
import DefaultLayoutHrm from "./DefaultLayout";

export default function DefaultLayoutHrmAdmin({ children }) {
  return <DefaultLayoutHrm admin>{children}</DefaultLayoutHrm>;
}
