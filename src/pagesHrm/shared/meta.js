// Nhãn / màu / cách tính giờ của module 20 — bản mô tả phía frontend của ApiDuAnRac/src/HRM/rules.js
// (sửa trạng thái / cách tính giờ ở backend thì sửa cả ở đây).
export { fmtWhen, fmtYmd, fmtFull, norm, setServerNow, nowVn, todayYmd, addDays } from "~/pagesIncident/shared/meta";

/** Trạng thái phiếu: luôn hiện chấm màu + chữ */
export const STATUS = {
  pending: { label: "Chờ duyệt", dot: "bg-amber-500", text: "text-amber-700" },
  returned: { label: "Trả lại sửa", dot: "bg-orange-500", text: "text-orange-700" },
  approved: { label: "Đã duyệt", dot: "bg-blue-500", text: "text-blue-700" },
  reported: { label: "Chờ xác nhận", dot: "bg-violet-500", text: "text-violet-700" },
  confirmed: { label: "Hoàn tất", dot: "bg-emerald-500", text: "text-emerald-700" },
  rejected: { label: "Từ chối", dot: "bg-red-500", text: "text-red-700" },
  cancelled: { label: "Đã huỷ", dot: "bg-slate-400", text: "text-slate-500" },
};
export const STATUS_ORDER = ["pending", "returned", "approved", "reported", "confirmed", "rejected", "cancelled"];
/** Đã báo thực hiện → hiện số thực tế */
export const ACTUAL = ["reported", "confirmed"];

export const APPROVAL = {
  waiting: { label: "Chưa tới lượt", text: "text-slate-400" },
  pending: { label: "Đang chờ", text: "text-amber-700" },
  approved: { label: "Đã duyệt", text: "text-emerald-700" },
  rejected: { label: "Từ chối", text: "text-red-700" },
  returned: { label: "Trả lại", text: "text-orange-700" },
  skipped: { label: "—", text: "text-slate-400" },
};

export const EVENT_TEXT = {
  create: "lập phiếu",
  edit: "sửa phiếu",
  resubmit: "sửa và gửi lại",
  approve: "duyệt",
  reject: "từ chối",
  return: "trả lại để sửa",
  cancel: "huỷ phiếu",
  report: "báo thực hiện",
  confirm: "xác nhận kết quả",
  unconfirm: "yêu cầu báo lại",
  comment: "bình luận",
  delete: "xoá phiếu",
};

/** Mã hiển thị: 12 → TC-0012 */
export const planCode = (id) => `TC-${String(id).padStart(4, "0")}`;
export const notificationLink = (n, R) => (n.planId ? `${R.hrOtView}/${n.planId}` : R.hrm);

/** 'H:mm' / '17h30' → 'HH:mm' hoặc null (như rules.hm) */
export function hm(v) {
  const m = /^(\d{1,2})\s*[:hH.]\s*(\d{2})?$/.exec(String(v ?? "").trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] || 0);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
}
/** Số giờ từ bắt đầu tới kết thúc; kết thúc ≤ bắt đầu = qua đêm (như rules.hoursBetween) */
export function hoursBetween(start, end) {
  const a = hm(start);
  const b = hm(end);
  if (!a || !b) return null;
  const mins = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return Math.round(((mins(b) - mins(a) + 1440) % 1440) / 60 * 100) / 100;
}
/** 3.5 → "3,5"; null → "" */
export const fmtNum = (x, digits = 2) => (x === null || x === undefined || x === "" ? "" : Number(x).toLocaleString("vi-VN", { maximumFractionDigits: digits }));
export const fmtHours = (x) => (x === null || x === undefined ? "" : `${fmtNum(x)} giờ`);
/** 'YYYY-MM-DD' → 'Thứ 2, 08/12/2026' */
export function fmtDay(s, withYear = true) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return s || "";
  const d = new Date(`${s}T00:00:00`);
  const wd = ["CN", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"][d.getDay()];
  const [y, m, dd] = s.split("-");
  return `${wd}, ${dd}/${m}${withYear ? `/${y}` : ""}`;
}
/** Số người của 1 dòng: người đích danh, không có thì số người yêu cầu */
export const linePeople = (l) => (l.workers?.length || Number(l.requiredPeople) || 0);

/* ======================= MẪU GIẤY "BẢNG KẾ HOẠCH TĂNG CA" (in / Excel) ======================= */
// Chữ Hàn đọc từ ảnh mẫu giấy (độ phân giải thấp) — sửa ở đây nếu khác bản gốc.
export const FORM = {
  code: "IQ-THLA-TH-019.B2",
  company: ["CÔNG TY TNHH", "THUẬN HƯNG LONG AN"],
  title: "BẢNG KẾ HOẠCH TĂNG CA",
  titleKo: "야근계획표",
  total: "TỔNG CỘNG(합계)",
  signers: ["TỔ TRƯỞNG(팀장)", "TRƯỞNG BỘ PHẬN(공장장)", "TP.SẢN XUẤT(생산 관리자)", "LÃNH ĐẠO(사장)"],
};
/** Cột theo đúng thứ tự mẫu giấy. group = tiêu đề gộp phía trên; sum = cộng ở dòng TỔNG CỘNG */
export const FORM_COLUMNS = [
  { key: "customer", vi: "CTY", ko: "회사", w: 8 },
  { key: "itemCode", vi: "MÃ HÀNG", ko: "스타일 넘버", w: 11 },
  { key: "fabricColor", vi: "MÀU VẢI", ko: "원단 칼라", w: 9 },
  { key: "fabricSize", vi: "KÍCH VẢI", ko: "원단 사이즈", w: 9 },
  { key: "printColor", vi: "MÀU IN", ko: "인쇄 칼라", w: 9 },
  { key: "printTimes", vi: "SỐ LẦN IN", ko: "인쇄횟수", w: 7, num: true },
  { key: "orderQty", vi: "SL ĐƠN", ko: "오더수량", w: 8, num: true, sum: true },
  { key: "receivedQty", vi: "SL NHẬN", ko: "원단입고 수량", w: 8, num: true, sum: true },
  { key: "remainingQty", vi: "SL TỒN", ko: "인쇄후 남은수량", w: 8, num: true, sum: true },
  { key: "outputPerHour", vi: "KHSX", ko: "시간당 생산량", w: 8, num: true, group: "THỜI GIAN 작업시간" },
  { key: "startTime", vi: "BẮT ĐẦU", ko: "시작", w: 7, group: "THỜI GIAN 작업시간" },
  { key: "endTime", vi: "KẾT THÚC", ko: "종료", w: 7, group: "THỜI GIAN 작업시간" },
  { key: "unitName", vi: "BP/TỔ", ko: "작업조", w: 8 },
  { key: "jobDesc", vi: "CÔNG VIỆC", ko: "작업", w: 12, group: "THỰC HIỆN 작업내용" },
  { key: "requiredPeople", vi: "SỐ NGƯỜI YÊU CẦU", ko: "작업 인원", w: 8, num: true, sum: true, group: "THỰC HIỆN 작업내용" },
  { key: "actualQty", vi: "SL THỰC HIỆN", ko: "작업 가능수량", w: 9, num: true, sum: true, group: "THỰC HIỆN 작업내용" },
  { key: "managerNote", vi: "XÁC NHẬN CỦA QL", ko: "관리자 확인란", w: 10 },
  { key: "note", vi: "GHI CHÚ", ko: "비고", w: 12 },
];
/** Giá trị 1 ô của mẫu giấy: số người = người đích danh (nếu có); ghi chú kèm tên người tăng ca */
export function formCell(l, key) {
  if (key === "requiredPeople") return linePeople(l);
  if (key === "unitName") return l.unitName || "";
  if (key === "note") {
    const names = (l.workers || []).map((w) => w.fullName).join(", ");
    return [l.note, names && `NV: ${names}`].filter(Boolean).join(" — ");
  }
  const v = l[key];
  return v === null || v === undefined ? "" : v;
}
