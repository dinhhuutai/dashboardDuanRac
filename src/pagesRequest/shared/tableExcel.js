// Excel cho trường BẢNG của đề xuất (vd. "Đính kèm nội dung chi tiết mua") — làm trên trình duyệt, không qua máy chủ.
//   downloadTemplate(field)          tải tệp mẫu .xlsx: dòng tiêu đề = các cột cần điền (+ trang "Hướng dẫn")
//   readTableFile(field, file)       đọc tệp Excel → "kế hoạch nhập": trang tính + dòng tiêu đề + cột Excel đoán cho từng cột của bảng
//   autoMap / columnOptions / headerChoices / buildRows   dùng cho hộp "Ghép cột Excel" (FieldInput.js) khi chưa khớp hết
//   exportTable(field, rows, name)   xuất bảng đã có (kể cả cột tự tính + dòng tổng) ra .xlsx
// Thư viện xlsx-js-style (~400 KB) chỉ tải khi bấm.
//
// 2026-11-30 — người dùng báo nhập tệp Excel của họ thì "mấy cột không ra thông tin": trước chỉ khớp tiêu đề cột GIỐNG HỆT
// tên cột của bảng (bỏ dấu / hoa thường) → tệp ghi "Số lượng" không vào cột "SL", "Tên hàng hoá" không vào "Nội dung mua"…
// Nay chấm điểm: trùng tên 100 · bỏ phần trong ngoặc ("Đơn giá (VNĐ)") 96 · cùng nhóm từ đồng nghĩa 90 · chữ cái đầu
// ("ĐVT" = Đơn Vị Tính) 88 · tên này mở đầu tên kia 70 · chứa nhau 62 · chung nửa số từ 55. Có cột < 96 hoặc chưa khớp
// → hộp ghép cột cho người dùng xem / chọn lại trước khi nhập.
import { columnSum, computeRow, isMoneyCol, isNumericCol, rowHasData } from "./fieldTypes";

const load = () => import("xlsx-js-style");
const fold = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[đð]/g, "d"); // "Ð" (U+00D0) hay bị gõ nhầm thay "Đ"
const norm = (s) => fold(s).replace(/[^a-z0-9]/g, "");
const pad = (n) => String(n).padStart(2, "0");
const safeName = (s) => String(s || "bang").replace(/[\\/:*?"<>|\r\n]+/g, " ").trim().slice(0, 80) || "bang";

const TYPE_HINT = {
  text: "Chữ",
  number: "Số (vd 2 hoặc 1,5)",
  currency: "Số tiền, không ghi chữ đ (vd 1500000 hoặc 1.500.000)",
  date: "Ngày (dd/mm/yyyy)",
  formula: "Tự tính — không cần điền",
};

/**
 * "1.500.000" "1,500,000" "2.938" (= 2938) "1,5" "8.5" " 315.000 đ" → số. Không phải số → null.
 * 1 dấu phân cách + đúng 3 chữ số sau = phân cách nghìn (cách viết VN); có cả "." và "," → dấu đứng sau là thập phân.
 */
export function parseNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v ?? "").replace(/\s/g, "").replace(/(vnđ|vnd|đồng|đ)$/i, "");
  if (!s) return null;
  let neg = false;
  if (s.startsWith("-")) { neg = true; s = s.slice(1); }
  if (!/^\d[\d.,]*$/.test(s) || /[.,]$/.test(s)) return null;
  const dots = (s.match(/\./g) || []).length, commas = (s.match(/,/g) || []).length;
  let n;
  if (dots && commas) {
    const dec = s.lastIndexOf(".") > s.lastIndexOf(",") ? "." : ",";
    const [intPart, frac, extra] = s.split(dec);
    if (extra !== undefined) return null;
    n = Number(`${intPart.split(dec === "." ? "," : ".").join("")}.${frac}`);
  } else if (!dots && !commas) n = Number(s);
  else {
    const parts = s.split(dots ? "." : ",");
    if (parts.length > 2) n = parts.slice(1).every((g) => g.length === 3) ? Number(parts.join("")) : NaN;
    else if (parts[1].length === 3 && parts[0] !== "0") n = Number(parts.join(""));
    else n = Number(`${parts[0]}.${parts[1]}`);
  }
  if (!Number.isFinite(n)) return null;
  return neg ? -n : n;
}

/** Ô ngày Excel (Date / "dd/mm/yyyy" / "yyyy-mm-dd") → "YYYY-MM-DD"; không đọc được → null */
function parseDate(v) {
  if (v instanceof Date && !Number.isNaN(v.getTime())) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
  const s = String(v ?? "").trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

const inputCols = (field) => (field.columns || []).filter((c) => c.type !== "formula");

function headerStyle() {
  return { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "2563EB" } }, alignment: { vertical: "center", wrapText: true }, border: { bottom: { style: "thin", color: { rgb: "94A3B8" } } } };
}
const colWidth = (c) => ({ wch: c.type === "text" ? 34 : c.type === "date" ? 14 : 18 });

/** Tải tệp mẫu .xlsx cho trường bảng */
export async function downloadTemplate(field) {
  const XLSX = await load();
  const cols = inputCols(field);
  const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.label)]);
  cols.forEach((c, i) => { const k = XLSX.utils.encode_cell({ r: 0, c: i }); if (ws[k]) ws[k].s = headerStyle(); });
  ws["!cols"] = cols.map(colWidth);
  ws["!rows"] = [{ hpt: 24 }];

  const guide = [
    [`Mẫu nhập "${field.label}"`],
    [],
    ["Cách dùng: điền mỗi dòng 1 mục ở trang \"Nhập liệu\" (giữ nguyên dòng tiêu đề), lưu tệp, rồi bấm \"Nhập từ Excel\" ở form đề xuất."],
    [`Tối đa ${field.maxRows || 50} dòng. Dòng trống và dòng "Tổng cộng" được bỏ qua.`],
    [],
    ["Cột", "Cách điền"],
    ...(field.columns || []).map((c) => [c.label, TYPE_HINT[c.type] || TYPE_HINT.text]),
  ];
  const wg = XLSX.utils.aoa_to_sheet(guide);
  wg.A1.s = { font: { bold: true, sz: 13 } };
  ["A6", "B6"].forEach((k) => { if (wg[k]) wg[k].s = headerStyle(); });
  wg["!cols"] = [{ wch: 34 }, { wch: 60 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Nhập liệu");
  XLSX.utils.book_append_sheet(wb, wg, "Hướng dẫn");
  XLSX.writeFile(wb, `Mau - ${safeName(field.label)}.xlsx`);
}

/* ------------------------------ Ghép tiêu đề cột Excel ↔ cột của bảng ------------------------------ */
// Nhóm tên hay gặp trên phiếu mua hàng / tạm ứng (viết liền, không dấu). Cùng nhóm = cùng nghĩa.
const SYNONYMS = [
  ["noidung", "noidungmua", "noidungdenghi", "noidungchitiet", "tenhang", "tenhanghoa", "tenhanghoadichvu", "hanghoa", "hanghoadichvu", "tenvattu", "vattu",
    "tensanpham", "sanpham", "mathang", "tenmathang", "tenthietbi", "thietbi", "diengiai", "mota", "quycach", "tenhangquycach", "tenvattuquycach", "ten", "item", "description"],
  ["dvt", "donvitinh", "donvi", "dv", "unit", "uom"],
  ["sl", "soluong", "sluong", "soluongmua", "soluongdenghi", "qty", "quantity", "khoiluong"],
  ["dongia", "gia", "giamua", "giaban", "dongiamua", "dongiadukien", "giadukien", "price", "unitprice"],
  ["thanhtien", "tongtien", "sotien", "tien", "giatri", "amount"],
  ["nhacungcap", "ncc", "noimua", "donvicungcap", "nhacc", "supplier", "vendor"],
  ["lydo", "lydomua", "lydodenghi", "mucdich", "mucdichmua", "mucdichsudung", "reason", "purpose"],
  ["ghichu", "note", "notes", "remark"],
  ["ngay", "ngaycan", "ngaycanhang", "ngaygiao", "ngaygiaohang", "thoigian", "thoihan", "date"],
];
const SYN_GROUP = new Map(SYNONYMS.flatMap((g, i) => g.map((w) => [w, i])));
const IGNORE_HEAD = new Set(["stt", "tt", "sott", "so", "no", "nr"]); // cột số thứ tự: bảng tự đánh số

function keyOf(label) {
  const all = fold(label).split(/[^a-z0-9]+/).filter(Boolean);
  const core = fold(String(label ?? "").replace(/\([^)]*\)|\[[^\]]*\]/g, " ")).split(/[^a-z0-9]+/).filter(Boolean);
  const w = core.length ? core : all;
  return { full: all.join(""), core: w.join(""), words: w, ini: w.length > 1 ? w.map((x) => x[0]).join("") : "" };
}

function scoreOne(h, c) {
  if (!h.full || !c.full) return 0;
  if (h.full === c.full) return 100;
  if (h.core === c.core) return 96;
  const gh = SYN_GROUP.get(h.core) ?? SYN_GROUP.get(h.full), gc = SYN_GROUP.get(c.core) ?? SYN_GROUP.get(c.full);
  if (gh !== undefined && gh === gc) return 90;
  if ((c.ini.length >= 2 && h.core === c.ini) || (h.ini.length >= 2 && c.core === h.ini)) return 88;
  // tiêu đề MỞ ĐẦU bằng 1 tên cùng nghĩa: "Tên hàng hoá quy cách" ~ "Nội dung mua", "Số lượng đề nghị" ~ "SL"
  if (gc !== undefined && SYNONYMS[gc].some((w) => w.length >= 5 && h.core.startsWith(w))) return 80;
  if (gh !== undefined && SYNONYMS[gh].some((w) => w.length >= 5 && c.core.startsWith(w))) return 80;
  const [a, b] = h.core.length <= c.core.length ? [h.core, c.core] : [c.core, h.core];
  if (a.length >= 4 && b.startsWith(a)) return 70;
  if (a.length >= 5 && b.includes(a)) return 62;
  const hw = new Set(h.words.filter((x) => x.length >= 2)), cw = c.words.filter((x) => x.length >= 2);
  const common = cw.filter((x) => hw.has(x));
  if (common.some((x) => x.length >= 3) && common.length / Math.max(hw.size, cw.length) >= 0.5) return 55;
  return 0;
}

/** Điểm giống nhau giữa tiêu đề cột Excel và tên cột của bảng: 0 (khác) … 100 (trùng tên) */
export function headerScore(header, label) {
  const c = keyOf(label);
  let best = scoreOne(keyOf(header), c);
  // tiêu đề nhiều phần: "Tên hàng hoá, quy cách" · "Số lượng / Qty" · xuống dòng → xét từng phần (kém trùng cả câu 1 bậc)
  const parts = String(header ?? "").split(/[,;/\n\r|]+/).filter((x) => x.trim());
  if (parts.length > 1) for (const p of parts) best = Math.max(best, Math.min(92, scoreOne(keyOf(p), c) - 4));
  return Math.max(0, best);
}
export const EXACT_SCORE = 96;
const MIN_SCORE = 55;
const HEADER_SCAN = 30; // dòng tiêu đề nằm trong 30 dòng đầu (tệp hay có tên công ty, tên phiếu ở trên)

/** Dòng tiêu đề → { map: {khoá cột bảng: chỉ số cột Excel}, score: {khoá: điểm}, total } — mỗi cột Excel chỉ dùng 1 lần */
export function autoMap(field, headerLine) {
  const cols = inputCols(field);
  const pairs = [];
  (headerLine || []).forEach((h, j) => {
    if (IGNORE_HEAD.has(keyOf(h).core)) return;
    for (const c of cols) { const s = headerScore(h, c.label); if (s >= MIN_SCORE) pairs.push({ j, key: c.key, s }); }
  });
  pairs.sort((x, y) => y.s - x.s || x.j - y.j);
  const map = {}, score = {}, used = new Set();
  let total = 0;
  for (const p of pairs) {
    if (p.key in map || used.has(p.j)) continue;
    map[p.key] = p.j; score[p.key] = p.s; used.add(p.j); total += p.s;
  }
  return { map, score, total };
}

const filled = (x) => x !== "" && x !== null && x !== undefined && !(typeof x === "string" && !x.trim());

/**
 * Đọc tệp Excel → kế hoạch nhập: mọi trang tính (dạng mảng 2 chiều), trang + dòng tiêu đề khớp nhiều nhất, cột đoán sẵn.
 * exact = mọi cột cần điền đều khớp tên (≥ 96 điểm) → nhập luôn, không cần hỏi.
 */
export async function readTableFile(field, file) {
  const XLSX = await load();
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array", cellDates: true });
  const hidden = new Set((wb.Workbook?.Sheets || []).map((s, i) => (s?.Hidden ? wb.SheetNames[i] : null)).filter(Boolean));
  const sheets = wb.SheetNames.filter((n) => !hidden.has(n)).map((name) => {
    const ws = wb.Sheets[name];
    const range = ws?.["!ref"] ? XLSX.utils.decode_range(ws["!ref"]) : null;
    // blankrows: true → chỉ số dòng khớp số dòng Excel (báo lỗi "Dòng 12" đúng như người dùng thấy)
    const all = range ? XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: true, blankrows: true }) : [];
    while (all.length && !all[all.length - 1].some(filled)) all.pop();
    return { name, all, r0: range?.s.r || 0, c0: range?.s.c || 0 };
  }).filter((s) => s.all.length);
  if (!sheets.length) {
    const e = new Error("Tệp Excel không có dữ liệu");
    e.user = true;
    throw e;
  }
  let best = null;
  sheets.forEach((s, si) => {
    const m = scanHeader(field, s.all);
    if (m && (!best || m.total > best.total)) best = { sheet: si, ...m };
  });
  if (!best) best = { sheet: 0, header: guessHeader(sheets[0].all), ...autoMap(field, []) };
  const cols = inputCols(field);
  return {
    fileName: file.name,
    sheets,
    sheet: best.sheet,
    header: best.header,
    map: best.map,
    score: best.score,
    exact: cols.length > 0 && cols.every((c) => (best.score[c.key] || 0) >= EXACT_SCORE),
  };
}

/** Dòng tiêu đề khớp nhiều nhất trong 30 dòng đầu của 1 trang tính → { header, map, score, total } | null */
function scanHeader(field, all) {
  let best = null;
  for (let h = 0; h < Math.min(HEADER_SCAN, all.length); h++) {
    const m = autoMap(field, all[h]);
    if (m.total > 0 && (!best || m.total > best.total)) best = { header: h, ...m };
  }
  return best;
}

/** Đổi trang tính trong hộp ghép cột → dòng tiêu đề nên dùng của trang đó */
export function bestHeader(field, plan, sheetIdx) {
  const all = plan.sheets[sheetIdx]?.all || [];
  return scanHeader(field, all)?.header ?? guessHeader(all);
}

/** Không cột nào khớp tên → đoán dòng tiêu đề = dòng nhiều ô chữ nhất trong 30 dòng đầu */
function guessHeader(all) {
  let bestH = 0, bestN = -1;
  for (let h = 0; h < Math.min(HEADER_SCAN, all.length); h++) {
    const n = (all[h] || []).filter((x) => typeof x === "string" && x.trim() && !/^\d+([.,]\d+)?$/.test(x.trim())).length;
    if (n > bestN) { bestN = n; bestH = h; }
  }
  return bestH;
}

const colLetter = (n) => {
  let s = "";
  for (let x = n + 1; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};
const sampleText = (v) => (v instanceof Date ? (parseDate(v) || "").split("-").reverse().join("/") : typeof v === "number" ? v.toLocaleString("vi-VN", { maximumFractionDigits: 4 }) : String(v).replace(/\s+/g, " ").trim());

const TOTAL_ROW = new Set(["tong", "tongcong", "cong", "congtien", "tongtien", "tongso", "total", "sum", "grandtotal"]);
// khối ký tên dưới bảng → dừng đọc (không nhập "Người lập", "Giám đốc"… thành 1 dòng hàng)
const SIGN_ROW = new Set(["nguoilap", "nguoilapbieu", "nguoidenghi", "nguoiduyet", "nguoinhan", "nguoigiao", "kyten", "kyghirohoten", "kyvaghirohoten",
  "truongphong", "truongbophan", "giamdoc", "phogiamdoc", "tonggiamdoc", "ketoan", "ketoantruong", "thukho", "xacnhan", "duyet", "pheduyet"]);

/** Các dòng dữ liệu dưới dòng tiêu đề: bỏ dòng Tổng / Cộng / "Bằng chữ", dừng ở khối ký tên → [{ i, line }] */
function dataLines(s, header, limit = Infinity) {
  const out = [];
  for (let i = header + 1; s && i < s.all.length && out.length < limit; i++) {
    const line = s.all[i] || [];
    const keys = line.filter(filled).map(norm);
    if (!keys.length) continue;
    if (out.length && keys.some((k) => SIGN_ROW.has(k))) break;
    if (keys.some((k) => TOTAL_ROW.has(k) || k.startsWith("bangchu") || k.startsWith("sotienbangchu") || k.startsWith("vietbangchu"))) continue;
    out.push({ i, line });
  }
  return out;
}

/** Các cột Excel để chọn (có tiêu đề hoặc có dữ liệu dưới dòng tiêu đề): { j, letter, title, samples } */
export function columnOptions(plan, sheetIdx, header) {
  const s = plan.sheets[sheetIdx];
  if (!s) return [];
  const head = s.all[header] || [];
  const body = dataLines(s, header, 60).map((x) => x.line);
  const width = Math.max(head.length, ...body.map((x) => x.length), 0);
  const out = [];
  for (let j = 0; j < width; j++) {
    const samples = [];
    for (const line of body) { if (filled(line[j]) && samples.length < 3) samples.push(sampleText(line[j]).slice(0, 40)); }
    const title = filled(head[j]) ? sampleText(head[j]).slice(0, 50) : "";
    if (title || samples.length) out.push({ j, letter: colLetter(s.c0 + j), title, samples });
  }
  return out;
}

/** Dòng chọn làm tiêu đề: { h, label } — 30 dòng đầu có chữ */
export function headerChoices(plan, sheetIdx) {
  const s = plan.sheets[sheetIdx];
  if (!s) return [];
  const out = [];
  for (let h = 0; h < Math.min(HEADER_SCAN, s.all.length); h++) {
    const cells = (s.all[h] || []).filter(filled).map(sampleText);
    if (cells.length) out.push({ h, label: `Dòng ${s.r0 + h + 1}: ${cells.slice(0, 5).join(" · ")}`.slice(0, 90) });
  }
  return out;
}

/**
 * Dựng các dòng của bảng từ trang tính + dòng tiêu đề + cách ghép cột (map: khoá cột bảng → chỉ số cột Excel).
 * Bỏ dòng trống, dòng "Tổng cộng", dòng "Bằng chữ"; dừng ở khối ký tên. Số kiểu VN "1.200.000", ngày dd/mm/yyyy.
 * @returns { rows, bad: [ô không đọc được], cut, matched: [nhãn], missing: [nhãn cột để trống] }
 */
export function buildRows(field, plan, sheetIdx, header, map) {
  const s = plan.sheets[sheetIdx];
  const cols = inputCols(field);
  const used = cols.filter((c) => Number.isInteger(map?.[c.key]));
  const max = field.maxRows || 50;
  const rows = [], bad = [];
  let cut = 0;
  for (const { i, line } of dataLines(s, header)) {
    const at = (c) => `Dòng ${s.r0 + i + 1}, cột ${colLetter(s.c0 + map[c.key])} ("${c.label}")`;
    const r = {};
    for (const c of used) {
      const raw = line[map[c.key]];
      if (!filled(raw)) continue;
      if (c.type === "number" || c.type === "currency") {
        const n = parseNumber(raw);
        if (n === null) { bad.push(`${at(c)}: "${String(raw).slice(0, 30)}" không phải số`); continue; }
        r[c.key] = c.type === "currency" ? Math.round(n) : n;
      } else if (c.type === "date") {
        const d = parseDate(raw);
        if (!d) { bad.push(`${at(c)}: "${String(raw).slice(0, 30)}" không phải ngày`); continue; }
        r[c.key] = d;
      } else {
        r[c.key] = (raw instanceof Date ? parseDate(raw) : String(raw)).trim().slice(0, 1000);
      }
    }
    if (!rowHasData(field.columns, r)) continue;
    if (rows.length >= max) { cut += 1; continue; }
    rows.push(computeRow(field.columns, r));
  }
  return {
    rows,
    bad,
    cut,
    matched: used.map((c) => c.label),
    missing: cols.filter((c) => !used.includes(c)).map((c) => c.label),
  };
}

/** Xuất bảng đã có ra .xlsx (cột tự tính tính lại, dòng tổng cho cột bật "Tính tổng") */
export async function exportTable(field, rows, fileName) {
  const XLSX = await load();
  const cols = field.columns || [];
  const list = (Array.isArray(rows) ? rows : []).map((r) => computeRow(cols, r || {}));
  const cell = (c, v) => {
    if (v === undefined || v === null || v === "") return "";
    if (isNumericCol(c)) { const n = parseNumber(v); return n === null ? String(v) : n; }
    if (c.type === "date") { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v)); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(v); }
    return String(v);
  };
  const aoa = [["STT", ...cols.map((c) => c.label)], ...list.map((r, i) => [i + 1, ...cols.map((c) => cell(c, r[c.key]))])];
  const sums = cols.map((c) => (c.sum && isNumericCol(c) ? columnSum(cols, list, c.key) : null));
  const hasTotal = sums.some((s) => s !== null);
  if (hasTotal) aoa.push(["", ...cols.map((c, i) => (sums[i] !== null ? sums[i] : i === 0 ? "Tổng cộng" : ""))]);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  for (let c = 0; c <= cols.length; c++) { const k = XLSX.utils.encode_cell({ r: 0, c }); if (ws[k]) ws[k].s = headerStyle(); }
  // định dạng số: tiền không lẻ, số tối đa 4 chữ số thập phân; dòng tổng in đậm
  for (let r = 1; r < aoa.length; r++) {
    cols.forEach((c, i) => {
      const k = XLSX.utils.encode_cell({ r, c: i + 1 });
      if (!ws[k]) return;
      const style = {};
      if (typeof ws[k].v === "number") { ws[k].z = isMoneyCol(cols, c) ? "#,##0" : "#,##0.####"; style.numFmt = ws[k].z; }
      else style.alignment = { wrapText: true, vertical: "top" };
      if (hasTotal && r === aoa.length - 1) style.font = { bold: true };
      ws[k].s = style;
    });
  }
  ws["!cols"] = [{ wch: 6 }, ...cols.map(colWidth)];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Chi tiết");
  XLSX.writeFile(wb, `${safeName(fileName || field.label)}.xlsx`);
}
