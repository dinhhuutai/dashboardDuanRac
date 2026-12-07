// Gọi API module 20 "Nhân sự (HRM)" (backend: ApiDuAnRac/src/HRM)
import http from "~/api/http";

const unwrap = (p) => p.then((r) => r.data?.data);
const silent = { silent: true }; // request chạy nền → không hiện thanh tiến trình

export function errorMessage(err, fallback = "Có lỗi xảy ra, vui lòng thử lại") {
  return err?.response?.data?.message || (err?.response ? fallback : "Không kết nối được máy chủ — kiểm tra mạng");
}

export const hrApi = {
  bootstrap: () => unwrap(http.get("/api/hr/me/bootstrap")),
  pulse: () => unwrap(http.get("/api/hr/me/pulse", silent)),
  directory: () => unwrap(http.get("/api/hr/directory", silent)),
  notifications: () => unwrap(http.get("/api/hr/notifications", { params: { limit: 30 }, ...silent })),
  readNotifications: (body) => unwrap(http.post("/api/hr/notifications/read", body, silent)),

  // Phiếu tăng ca
  plans: (params, opts) => unwrap(http.get("/api/hr/plans", { params, ...opts })), // { box, status, from, to, departmentId, teamId, q, page, size }
  plan: (id, opts) => unwrap(http.get(`/api/hr/plans/${id}`, opts)),
  createPlan: (body) => unwrap(http.post("/api/hr/plans", body)),
  updatePlan: (id, body) => unwrap(http.put(`/api/hr/plans/${id}`, body)),
  act: (id, action, body) => unwrap(http.post(`/api/hr/plans/${id}/${action}`, body)), // approve|reject|return|cancel|report|confirm|unconfirm|comment|delete

  // Tổng hợp
  report: (params) => unwrap(http.get("/api/hr/report", { params })), // { from, to, departmentId, teamId, include }
  myOvertime: (params) => unwrap(http.get("/api/hr/me/overtime", { params })),

  // Cài đặt (admin)
  approvers: () => unwrap(http.get("/api/hr/admin/approvers")),
  addApprovers: (body) => unwrap(http.post("/api/hr/admin/approvers", body)),
  removeApprover: (id) => unwrap(http.delete(`/api/hr/admin/approvers/${id}`)),
};
