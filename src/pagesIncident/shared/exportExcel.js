// Xuất danh sách sự cố ra Excel — tạo file ngay trên trình duyệt (xlsx-js-style tải lười), không tốn tài nguyên server.
import { IMPACT, PRIORITY, SOURCE, STATUS, fmtFull, fmtDuration, ticketCode } from "./meta";

const COLS = [
  ["Mã", 10, (t) => ticketCode(t.ticketId)],
  ["Thời gian báo", 17, (t) => fmtFull(t.reportedAt)],
  ["Người báo", 22, (t) => t.reporterName || ""],
  ["Nguồn báo", 14, (t) => SOURCE[t.source] || t.source],
  ["Loại sự cố", 20, (t) => t.categoryName || ""],
  ["Thiết bị", 26, (t) => (t.assetCode ? `${t.assetCode} · ${t.assetName}` : "")],
  ["Vị trí", 18, (t) => t.location || ""],
  ["Mô tả", 50, (t) => t.descPreview || t.title],
  ["Ảnh hưởng", 14, (t) => IMPACT[t.impact]?.short || ""],
  ["Ưu tiên", 12, (t) => PRIORITY[t.priority]?.label || ""],
  ["Nhóm xử lý", 18, (t) => t.teamName || ""],
  ["Người xử lý", 22, (t) => t.assigneeName || ""],
  ["Trạng thái", 14, (t) => STATUS[t.status]?.label || t.status],
  ["Hạn xử lý", 17, (t) => fmtFull(t.dueAt)],
  ["Xử lý xong", 17, (t) => fmtFull(t.resolvedAt)],
  ["Thời gian xử lý", 16, (t) => fmtDuration(t.reportedAt, t.resolvedAt)],
  ["Đúng hạn", 10, (t) => (t.onTime === true ? "Đúng hạn" : t.onTime === false ? "Trễ" : t.overdue ? "Quá hạn" : "")],
  ["Kết quả xử lý", 45, (t) => t.resolutionPreview || ""],
];

export async function exportTickets(rows, title = "Danh sach su co") {
  const XLSX = await import("xlsx-js-style");
  const head = COLS.map(([h]) => ({ v: h, t: "s", s: { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "1D4ED8" } }, alignment: { vertical: "center", wrapText: true } } }));
  const body = rows.map((t) => COLS.map(([, , f]) => ({ v: f(t) ?? "", t: "s", s: { alignment: { vertical: "top", wrapText: true } } })));
  const ws = XLSX.utils.aoa_to_sheet([head, ...body]);
  ws["!cols"] = COLS.map(([, w]) => ({ wch: w }));
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: body.length, c: COLS.length - 1 } }) };
  ws["!freeze"] = { xSplit: 0, ySplit: 1 };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sự cố");
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  XLSX.writeFile(wb, `${title} - ${stamp}.xlsx`);
}
