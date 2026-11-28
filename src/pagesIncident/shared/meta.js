// Nhãn / màu của module 19 — bản mô tả phía frontend của ApiDuAnRac/src/IncidentManagement/rules.js
// (sửa trạng thái / thao tác / ưu tiên ở backend thì sửa cả ở đây).

/** Trạng thái: luôn hiện chấm màu + chữ (không chỉ màu) */
export const STATUS = {
  new: { label: "Chưa nhận", dot: "bg-red-500", text: "text-red-700", hex: "#ef4444" },
  doing: { label: "Đang xử lý", dot: "bg-blue-500", text: "text-blue-700", hex: "#3b82f6" },
  paused: { label: "Tạm dừng", dot: "bg-amber-500", text: "text-amber-700", hex: "#f59e0b" },
  resolved: { label: "Chờ xác nhận", dot: "bg-violet-500", text: "text-violet-700", hex: "#8b5cf6" },
  closed: { label: "Hoàn tất", dot: "bg-emerald-500", text: "text-emerald-700", hex: "#10b981" },
  cancelled: { label: "Đã huỷ", dot: "bg-slate-400", text: "text-slate-500", hex: "#94a3b8" },
};
export const OPEN = ["new", "doing", "paused"];

export const PRIORITY = {
  urgent: { label: "Khẩn cấp", cls: "bg-red-600 text-white" },
  high: { label: "Cao", cls: "bg-orange-100 text-orange-800" },
  normal: { label: "Bình thường", cls: "bg-slate-100 text-slate-600" },
  low: { label: "Thấp", cls: "bg-slate-50 text-slate-500" },
};
export const PRIORITY_ORDER = ["urgent", "high", "normal", "low"];

/** Mức ảnh hưởng — câu hỏi cho người báo, dễ hiểu với công nhân */
export const IMPACT = {
  one: { label: "Chỉ mình tôi / 1 người", short: "1 người" },
  dept: { label: "Cả bộ phận / 1 phòng", short: "1 bộ phận" },
  many: { label: "Nhiều người, nhiều bộ phận", short: "Nhiều người" },
  stop: { label: "Dừng máy / dừng chuyền", short: "Dừng máy" },
};
export const IMPACT_ORDER = ["one", "dept", "many", "stop"];

export const SOURCE = {
  web: "Tự báo trên NOIBO",
  zalo: "Zalo",
  phone: "Điện thoại",
  direct: "Báo trực tiếp",
  email: "Email",
  other: "Khác",
};

/** Tình trạng ban đầu khi người xử lý ghi hộ */
export const INITIAL = [
  ["new", "Chưa làm", "Để nhóm nhận sau"],
  ["doing", "Đang làm", "Giao cho người xử lý"],
  ["closed", "Đã xong", "Ghi lại sự cố đã xử lý"],
];

/** Nội dung từng mục trên lịch sử */
export const EVENT_TEXT = {
  create: "báo sự cố",
  accept: "nhận xử lý",
  assign: "giao sự cố",
  pause: "tạm dừng",
  resume: "tiếp tục xử lý",
  resolve: "xử lý xong",
  confirm: "xác nhận hoàn tất",
  close: "đóng sự cố",
  reopen: "mở lại",
  cancel: "huỷ sự cố",
  comment: "bình luận",
  edit: "sửa sự cố",
};

/** Mã hiển thị: 12 → SC-0012 */
export const ticketCode = (id) => `SC-${String(id).padStart(4, "0")}`;

/** Bấm 1 thông báo → trang chi tiết */
export const notificationLink = (n, R) => (n.ticketId ? `${R.incidentView}/${n.ticketId}` : R.incident);

const pad = (n) => String(n).padStart(2, "0");
/** 'YYYY-MM-DD' → 'dd/mm/yyyy' */
export const fmtYmd = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s.split("-").reverse().join("/") : s || "");
/** 'YYYY-MM-DDTHH:mm:ss' (giờ VN) → 'dd/mm HH:mm' (năm khác → 'dd/mm/yy HH:mm') */
export function fmtWhen(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || "");
  if (!m) return "";
  const thisYear = String(new Date().getFullYear()) === m[1];
  return `${m[3]}/${m[2]}${thisYear ? "" : `/${m[1].slice(2)}`} ${m[4]}:${m[5]}`;
}
/** 'YYYY-MM-DDTHH:mm:ss' → 'dd/mm/yyyy HH:mm' (xuất Excel) */
export function fmtFull(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(s || "");
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "";
}
const ms = (s) => Date.parse(`${s}Z`); // chuỗi giờ VN không múi giờ → so sánh tương đối, cùng gốc
/** Số mili-giây → "35 phút" / "3 giờ 10 phút" / "2 ngày 4 giờ" */
export function fmtSpan(x) {
  if (!(x >= 0)) return "";
  const min = Math.round(x / 60000);
  if (min < 1) return "dưới 1 phút";
  if (min < 60) return `${min} phút`;
  const h = Math.floor(min / 60);
  if (h < 24) return `${h} giờ${min % 60 ? ` ${min % 60} phút` : ""}`;
  const d = Math.floor(h / 24);
  return `${d} ngày${h % 24 ? ` ${h % 24} giờ` : ""}`;
}
export const fmtDuration = (a, b) => (a && b ? fmtSpan(ms(b) - ms(a)) : "");

/**
 * Hạn xử lý → { text, tone } — tone: red (quá hạn) · amber (còn < 25% thời gian) · green (xong đúng hạn) · slate
 * @param t   sự cố { status, reportedAt, dueAt, resolvedAt }
 * @param now 'YYYY-MM-DDTHH:mm:ss' giờ VN (từ server, cộng thời gian đã trôi trên máy)
 */
export function slaInfo(t, now) {
  if (!t.dueAt) return null;
  if (t.status === "cancelled") return null;
  if (t.resolvedAt) {
    const late = ms(t.resolvedAt) - ms(t.dueAt);
    return late > 0 ? { text: `Trễ ${fmtSpan(late)}`, tone: "red" } : { text: "Đúng hạn", tone: "green" };
  }
  const left = ms(t.dueAt) - ms(now);
  if (left < 0) return { text: `Quá hạn ${fmtSpan(-left)}`, tone: "red" };
  const total = ms(t.dueAt) - ms(t.reportedAt);
  return { text: `Còn ${fmtSpan(left)}`, tone: total > 0 && left / total < 0.25 ? "amber" : "slate" };
}

/** Giờ VN hiện tại 'YYYY-MM-DDTHH:mm:ss' — lấy mốc server lúc khởi động + thời gian đã trôi (máy người dùng có thể sai giờ) */
let base = null;
export function setServerNow(s) { if (s) base = { server: ms(s), local: Date.now() }; }
export function nowVn() {
  const t = base ? base.server + (Date.now() - base.local) : Date.now() + 7 * 3600e3;
  return new Date(t).toISOString().slice(0, 19);
}
/** Ô datetime-local: 'YYYY-MM-DDTHH:mm' */
export const toLocalInput = (s) => (s || "").slice(0, 16);
export const todayYmd = () => nowVn().slice(0, 10);
export const addDays = (ymd, n) => {
  const d = new Date(`${ymd}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d");
