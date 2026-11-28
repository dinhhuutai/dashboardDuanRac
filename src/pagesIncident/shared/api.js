// Gọi API module 19 "Quản lý sự cố" (backend: ApiDuAnRac/src/IncidentManagement)
import http from "~/api/http";

const unwrap = (p) => p.then((r) => r.data?.data);
const silent = { silent: true }; // request chạy nền → không hiện thanh tiến trình

export function errorMessage(err, fallback = "Có lỗi xảy ra, vui lòng thử lại") {
  return err?.response?.data?.message || (err?.response ? fallback : "Không kết nối được máy chủ — kiểm tra mạng");
}

export const UPLOAD_ENDPOINT = "/api/sc/files/upload";

export const scApi = {
  bootstrap: () => unwrap(http.get("/api/sc/me/bootstrap")),
  pulse: () => unwrap(http.get("/api/sc/me/pulse", silent)),
  directory: () => unwrap(http.get("/api/sc/directory", silent)),
  notifications: () => unwrap(http.get("/api/sc/notifications", { params: { limit: 30 }, ...silent })),
  readNotifications: (body) => unwrap(http.post("/api/sc/notifications/read", body, silent)),

  // Sự cố
  tickets: (params, opts) => unwrap(http.get("/api/sc/tickets", { params, ...opts })), // { view, status, categoryId, teamId, assetId, priority, from, to, q, page, size }
  ticket: (id, opts) => unwrap(http.get(`/api/sc/tickets/${id}`, opts)),
  createTicket: (body) => unwrap(http.post("/api/sc/tickets", body)),
  updateTicket: (id, body) => unwrap(http.put(`/api/sc/tickets/${id}`, body)),
  act: (id, action, body) => unwrap(http.post(`/api/sc/tickets/${id}/${action}`, body)), // accept|assign|pause|resume|resolve|close|reopen|cancel|comment

  // Thiết bị
  assets: (params, opts) => unwrap(http.get("/api/sc/assets", { params, ...opts })), // { q, categoryId, teamId, active: 1|0|all }
  asset: (id, opts) => unwrap(http.get(`/api/sc/assets/${id}`, opts)),
  assetByCode: (code) => unwrap(http.get(`/api/sc/assets/code/${encodeURIComponent(code)}`)),
  createAsset: (body) => unwrap(http.post("/api/sc/assets", body)),
  updateAsset: (id, body) => unwrap(http.put(`/api/sc/assets/${id}`, body)),
  deleteAsset: (id) => unwrap(http.delete(`/api/sc/assets/${id}`)),

  // Bản đồ xưởng (sql/21)
  maps: (opts) => unwrap(http.get("/api/sc/maps", opts)),
  map: (id, opts) => unwrap(http.get(`/api/sc/maps/${id}`, opts)),
  mapStatus: (id) => unwrap(http.get(`/api/sc/maps/${id}/status`, silent)),
  saveMap: (id, body) => unwrap(id ? http.put(`/api/sc/maps/${id}`, body) : http.post("/api/sc/maps", body)),
  deleteMap: (id) => unwrap(http.delete(`/api/sc/maps/${id}`)),

  // Cài đặt (admin)
  saveTeam: (id, body) => unwrap(id ? http.put(`/api/sc/admin/teams/${id}`, body) : http.post("/api/sc/admin/teams", body)),
  saveCategory: (id, body) => unwrap(id ? http.put(`/api/sc/admin/categories/${id}`, body) : http.post("/api/sc/admin/categories", body)),
};

export { silent };
