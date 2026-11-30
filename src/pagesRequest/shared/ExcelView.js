// Xem trước Excel (.xlsx/.xlsm) GIỐNG EXCEL — đọc bằng ExcelJS (tải lười, chỉ khi mở tệp):
// độ rộng cột, chiều cao dòng, dòng/cột ẩn, ô gộp, phông chữ (đậm / nghiêng / gạch chân / gạch ngang / cỡ / màu / tên phông),
// màu nền (kể cả màu theme + tint, màu "indexed" của tệp cũ), viền (mỏng / dày / nét đứt / chấm / đôi + màu),
// căn lề ngang / dọc, xuống dòng, thụt lề, chữ xoay dọc, định dạng số / tiền / % / ngày (SSF của SheetJS),
// chữ nhiều định dạng trong 1 ô, liên kết, ảnh chèn, đường lưới (tắt nếu tệp tắt), màu tab, mức phóng to của trang tính.
// Chưa có: biểu đồ, hình vẽ (shape), định dạng có điều kiện → thông báo dưới trang tính.
// .xls / .csv (ExcelJS không đọc được) → Attachments.js dùng bảng đơn giản của SheetJS.
//
// MỞ ĐÚNG CHỖ LƯU GẦN NHẤT (2026-11-30, người dùng yêu cầu giống Base): Excel ghi lúc lưu tệp trang tính đang mở
// (workbookView@activeTab), ô đang chọn + vùng chọn (selection) và vị trí cuộn (topLeftCell) của từng trang tính
// → mở xem trước vào thẳng trang tính đó, cuộn tới đúng chỗ, viền xanh ô đang chọn, tô nhạt vùng chọn.
// Dòng / cột cố định (Freeze Panes) đứng yên khi cuộn như Excel. ExcelJS bỏ mất topLeftCell khi không cố định dòng
// → tự đọc phần đầu XML của trang tính bằng JSZip (readViews).
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Plus } from "lucide-react";
import { cn } from "~/pagesForm/shared/ui";

const LIMIT_ROWS = 1000;
const LIMIT_COLS = 80;
const POS_MAX_ROWS = 2000; // ô đang chọn nằm dưới dòng 1000 → đọc thêm tới đó (tối đa 2000 dòng)
const POS_MAX_COLS = 150;
const HEAD_W = 44; // cột số dòng
const HEAD_H = 22; // dòng chữ cột A B C
const EMU_PX = 9525;
const colPx = (w) => Math.max(0, Math.round(w * 7 + 5)); // độ rộng Excel (số ký tự Calibri 11) → px
const rowPx = (pt) => Math.round((pt * 4) / 3);

/* ------------------------------ Màu ------------------------------ */
// Màu "indexed" (tệp Excel đời cũ / màu chuẩn): 0–63, 64 = chữ hệ thống, 65 = nền hệ thống
const INDEXED = [
  "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00", "FF00FF", "00FFFF", "000000", "FFFFFF", "FF0000", "00FF00", "0000FF", "FFFF00",
  "FF00FF", "00FFFF", "800000", "008000", "000080", "808000", "800080", "008080", "C0C0C0", "808080", "9999FF", "993366", "FFFFCC", "CCFFFF",
  "660066", "FF8080", "0066CC", "CCCCFF", "000080", "FF00FF", "FFFF00", "00FFFF", "800080", "800000", "008080", "0000FF", "00CCFF", "CCFFFF",
  "CCFFCC", "FFFF99", "99CCFF", "FF99CC", "CC99FF", "FFCC99", "3366FF", "33CCCC", "99CC00", "FFCC00", "FF9900", "FF6600", "666699", "969696",
  "003366", "339966", "003300", "333300", "993300", "993366", "333399", "333333", "000000", "FFFFFF",
];
// theme mặc định của Office (khi tệp không có theme)
const OFFICE_THEME = ["000000", "FFFFFF", "44546A", "E7E6E6", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47", "0563C1", "954F72"];
// chỉ số màu theme trong ô → vị trí trong clrScheme (dk1 lt1 dk2 lt2 accent1..6 hlink folHlink): Excel đảo 0↔1, 2↔3
const THEME_ORDER = [1, 0, 3, 2, 4, 5, 6, 7, 8, 9, 10, 11];

function readTheme(wb) {
  try {
    const xml = wb._themes?.theme1;
    if (!xml) return OFFICE_THEME;
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const scheme = doc.getElementsByTagName("a:clrScheme")[0];
    if (!scheme) return OFFICE_THEME;
    const out = [...scheme.children].map((el) => {
      const c = el.firstElementChild;
      return (c?.getAttribute("val") && c.tagName === "a:srgbClr" ? c.getAttribute("val") : c?.getAttribute("lastClr")) || null;
    });
    return OFFICE_THEME.map((d, i) => out[i] || d);
  } catch {
    return OFFICE_THEME;
  }
}

function hexToHsl(hex) {
  const n = parseInt(hex, 16);
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslToHex([h, s, l]) {
  const f = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) r = g = b = l;
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
  }
  return [r, g, b].map((x) => Math.round(x * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}
/** tint của Excel: < 0 tối đi, > 0 sáng lên (theo độ sáng HSL) */
function applyTint(hex, tint) {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex([h, s, tint < 0 ? l * (1 + tint) : l * (1 - tint) + tint]);
}

function colorFn(theme) {
  return (c) => {
    if (!c) return null;
    let hex = null;
    if (typeof c.argb === "string") hex = c.argb.length === 8 ? c.argb.slice(2) : c.argb.length === 6 ? c.argb : null;
    else if (c.theme !== undefined) hex = theme[THEME_ORDER[c.theme]] || null;
    else if (c.indexed !== undefined) hex = INDEXED[c.indexed] || null;
    if (!hex) return null;
    if (c.tint) hex = applyTint(hex, c.tint);
    return `#${hex}`;
  };
}

/* ------------------------------ Định dạng số ------------------------------ */
// trình duyệt dùng dấu thập phân "," (vi-VN) → đổi 1,500,000.5 thành 1.500.000,5 như Excel trên máy tiếng Việt
const COMMA_DECIMAL = (1.5).toLocaleString().includes(",");
const DATE_FIX = { "mm-dd-yy": "dd/mm/yyyy", "m/d/yy": "dd/mm/yyyy", "m/d/yy h:mm": "dd/mm/yyyy h:mm", "d-mmm-yy": "dd-mmm-yy" };
const isDateFmt = (f) => /[dmyhs]/i.test(String(f || "").replace(/"[^"]*"/g, "").replace(/\[[^\]]*\]/g, "").replace(/\\./g, "").replace(/General/gi, ""));
const swapSep = (s) => (COMMA_DECIMAL ? s.replace(/\d[\d.,]*\d|\d/g, (m) => m.replace(/[.,]/g, (ch) => (ch === "." ? "," : "."))) : s);
const serialOf = (d) => d.getTime() / 86400000 + 25569; // ExcelJS trả ngày theo UTC

function formatValue(v, numFmt, SSF) {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) return "";
    let fmt = DATE_FIX[numFmt] || numFmt;
    if (!fmt || fmt === "General" || !isDateFmt(fmt)) fmt = v.getUTCHours() || v.getUTCMinutes() ? "dd/mm/yyyy hh:mm" : "dd/mm/yyyy";
    try { return SSF ? SSF.format(fmt, serialOf(v)) : v.toISOString().slice(0, 10); } catch { return v.toISOString().slice(0, 10); }
  }
  if (typeof v === "number") {
    const fmt = DATE_FIX[numFmt] || numFmt || "General";
    try {
      const s = SSF ? SSF.format(fmt, v) : String(v);
      return isDateFmt(fmt) ? s : swapSep(s);
    } catch { return swapSep(String(v)); }
  }
  return String(v);
}

/** Giá trị ô ExcelJS → { text | runs (chữ nhiều định dạng), link, kind (number|bool|text) } */
function cellContent(cell, SSF) {
  let v = cell.value;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    if (v.richText) return { runs: v.richText, kind: "text" };
    if (v.hyperlink) return { text: typeof v.text === "object" ? (v.text.richText || []).map((x) => x.text).join("") : String(v.text ?? v.hyperlink), link: v.hyperlink, kind: "text" };
    if ("result" in v || "formula" in v || "sharedFormula" in v) v = v.result;
    if (v && typeof v === "object" && v.error) return { text: v.error, kind: "bool" };
    if (v && typeof v === "object" && !(v instanceof Date)) v = v.richText ? v.richText.map((x) => x.text).join("") : "";
  }
  if (v === null || v === undefined || v === "") return null;
  return { text: formatValue(v, cell.numFmt, SSF), kind: typeof v === "number" || v instanceof Date ? "number" : typeof v === "boolean" ? "bool" : "text" };
}

/* ------------------------------ Kiểu ô ------------------------------ */
function fontCss(font, color) {
  const css = {};
  if (!font) return css;
  if (font.bold) css.fontWeight = 700;
  if (font.italic) css.fontStyle = "italic";
  const deco = [];
  if (font.underline && font.underline !== "none") deco.push("underline");
  if (font.strike) deco.push("line-through");
  if (deco.length) css.textDecoration = deco.join(" ");
  if (font.underline === "double" || font.underline === "doubleAccounting") css.textDecorationStyle = "double";
  if (font.size) css.fontSize = `${(font.size * 4) / 3}px`;
  if (font.name) css.fontFamily = `"${font.name}", Calibri, Carlito, Arial, sans-serif`;
  const c = color(font.color);
  if (c) css.color = c;
  if (font.vertAlign === "superscript") css.verticalAlign = "super";
  if (font.vertAlign === "subscript") css.verticalAlign = "sub";
  return css;
}

const BORDER = {
  thin: [1, "solid"], hair: [1, "solid"], medium: [2, "solid"], thick: [3, "solid"], dotted: [1, "dotted"], dashed: [1, "dashed"],
  mediumDashed: [2, "dashed"], dashDot: [1, "dashed"], mediumDashDot: [2, "dashed"], dashDotDot: [1, "dotted"], mediumDashDotDot: [2, "dotted"],
  slantDashDot: [2, "dashed"], double: [3, "double"],
};
function borderCss(b, color) {
  if (!b?.style || !BORDER[b.style]) return null;
  const [w, s] = BORDER[b.style];
  return `${w}px ${s} ${color(b.color) || "#000"}`;
}

function fillColor(fill, color) {
  if (!fill) return null;
  if (fill.type === "pattern") {
    if (!fill.pattern || fill.pattern === "none") return null;
    return color(fill.fgColor) || (fill.pattern === "solid" ? null : color(fill.bgColor));
  }
  if (fill.type === "gradient") return color(fill.stops?.[0]?.color);
  return null;
}

const colName = (n) => {
  let s = "";
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};

/* ------------------------------ Vị trí đã lưu ------------------------------ */
/** "B57" → { r: 57, c: 2 }; "15" (dòng) / "B" (cột) cho vùng chọn cả dòng / cả cột */
function parseRef(s, end) {
  const m = /^\$?([A-Z]{0,3})\$?(\d*)$/i.exec(String(s || "").trim());
  if (!m || (!m[1] && !m[2])) return null;
  let c = 0;
  for (const ch of m[1].toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return { r: m[2] ? Number(m[2]) : end ? 1048576 : 1, c: c || (end ? 16384 : 1) };
}
/** "A15:XFD15 C3" → [{ top, left, bottom, right }] */
function parseSqref(s) {
  return String(s || "").split(/\s+/).filter(Boolean).slice(0, 20).map((part) => {
    const [a, b] = part.split(":");
    const p = parseRef(a, false), q = b ? parseRef(b, true) : p;
    if (!p || !q) return null;
    return { top: Math.min(p.r, q.r), left: Math.min(p.c, q.c), bottom: Math.max(p.r, q.r), right: Math.max(p.c, q.c) };
  }).filter(Boolean);
}
const attrsOf = (s) => {
  const o = {};
  for (const m of String(s || "").matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[m[1].replace(/^\w+:/, "")] = m[2] ?? m[3];
  return o;
};

/** Phần đầu XML của 1 trang tính (tới <sheetData>) — không giải nén cả trang tính lớn chỉ để lấy sheetView */
function readHead(file) {
  return new Promise((resolve) => {
    let s = "", done = false;
    const end = (v) => { if (!done) { done = true; resolve(v); } };
    try {
      const st = file.internalStream("string");
      st.on("data", (chunk) => {
        if (done) return;
        s += chunk;
        const i = s.search(/<(?:\w+:)?sheetData[\s>/]/);
        if (i >= 0) { st.pause(); end(s.slice(0, i)); } else if (s.length > 2e6) { st.pause(); end(s); }
      }).on("error", () => end(s)).on("end", () => end(s)).resume();
    } catch { end(""); }
  });
}

/** <sheetView> đầu tiên → { topLeft, active, ranges, frozenRows, frozenCols } */
function sheetViewOf(head) {
  const m = /<(?:\w+:)?sheetView\b([^>]*?)(\/>|>([\s\S]*?)<\/(?:\w+:)?sheetView>)/.exec(head);
  if (!m) return null;
  const sv = attrsOf(m[1]);
  const inner = m[3] || "";
  const pm = /<(?:\w+:)?pane\b([^>]*)>/.exec(inner);
  const pane = pm ? attrsOf(pm[1]) : null;
  const frozen = !!pane && (pane.state === "frozen" || pane.state === "frozenSplit");
  const sels = [...inner.matchAll(/<(?:\w+:)?selection\b([^>]*)>/g)].map((x) => attrsOf(x[1]));
  const activePane = pane?.activePane || "topLeft";
  const sel = sels.find((x) => (x.pane || "topLeft") === activePane) || sels[sels.length - 1] || null;
  const active = parseRef(sel?.activeCell) || parseRef(sel?.sqref?.split(/[\s:]/)[0]) || { r: 1, c: 1 };
  const ranges = parseSqref(sel?.sqref || sel?.activeCell);
  const frozenRows = frozen ? Math.max(0, parseInt(pane.ySplit || "0", 10) || 0) : 0;
  const frozenCols = frozen ? Math.max(0, parseInt(pane.xSplit || "0", 10) || 0) : 0;
  // cố định dòng/cột: vị trí cuộn là ô góc trái-trên của vùng cuộn (pane@topLeftCell); bình thường: sheetView@topLeftCell
  const topLeft = parseRef(frozen ? pane.topLeftCell : sv.topLeftCell) || (frozen ? { r: frozenRows + 1, c: frozenCols + 1 } : { r: 1, c: 1 });
  return { topLeft, active, ranges: ranges.length ? ranges : [{ top: active.r, left: active.c, bottom: active.r, right: active.c }], frozenRows, frozenCols };
}

/** Trang tính đang mở lúc lưu + vị trí đã lưu của từng trang tính (theo tên). Lỗi → null (mở trang đầu như cũ) */
async function readViews(buf) {
  const { default: JSZip } = await import("jszip");
  const zip = await JSZip.loadAsync(buf);
  const wbXml = await zip.file("xl/workbook.xml")?.async("string");
  if (!wbXml) return null;
  const relsXml = (await zip.file("xl/_rels/workbook.xml.rels")?.async("string")) || "";
  const rels = new Map([...relsXml.matchAll(/<(?:\w+:)?Relationship\b([^>]*)>/g)].map((x) => { const a = attrsOf(x[1]); return [a.Id, a.Target]; }));
  const bv = /<(?:\w+:)?workbookView\b([^>]*)>/.exec(wbXml);
  const activeTab = parseInt(attrsOf(bv?.[1]).activeTab || "0", 10) || 0;
  // Đọc tên bằng DOMParser để giải mã &amp; … đúng như ExcelJS
  const doc = new DOMParser().parseFromString(wbXml, "application/xml");
  const list = [...doc.getElementsByTagNameNS("*", "sheet")].map((el) => {
    const rid = [...el.attributes].find((a) => a.localName === "id")?.value;
    return { name: el.getAttribute("name"), target: rels.get(rid) };
  });
  const byName = {};
  await Promise.all(list.map(async ({ name, target }) => {
    if (!target) return;
    const path = target.startsWith("/") ? target.slice(1) : `xl/${target}`.replace(/[^/]+\/\.\.\//g, "");
    const file = zip.file(path);
    if (!file) return;
    const v = sheetViewOf(await readHead(file));
    if (v) byName[name] = v;
  }));
  return { activeName: list[activeTab]?.name ?? null, byName };
}

/* ------------------------------ Đọc tệp ------------------------------ */
/** ArrayBuffer .xlsx → mô hình hiển thị (chỉ dữ liệu thuần, không giữ đối tượng ExcelJS) */
export async function parseWorkbook(buf) {
  const [{ default: ExcelJS }, XLSX, views] = await Promise.all([
    import("exceljs"),
    import("xlsx").catch(() => null),
    readViews(buf).catch(() => null), // không đọc được vị trí → vẫn xem được tệp
  ]);
  const SSF = XLSX?.SSF || XLSX?.default?.SSF || null;
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  const color = colorFn(readTheme(wb));
  const sheets = [];
  wb.eachSheet((ws) => {
    if (ws.state && ws.state !== "visible") return;
    sheets.push(parseSheet(ws, wb, color, SSF, views?.byName?.[ws.name] || null));
  });
  const activeIndex = Math.max(0, sheets.findIndex((s) => s.name === views?.activeName));
  return { sheets, activeIndex };
}

function parseSheet(ws, wb, color, SSF, saved) {
  const view = ws.views?.[0] || {};
  const props = ws.properties || {};
  const defW = props.defaultColWidth || 8.43;
  const defH = props.defaultRowHeight || 15;
  const allRows = ws.rowCount || 0, allCols = ws.columnCount || 0;
  // ô đang chọn / vị trí cuộn nằm ngoài 1000 dòng × 80 cột đầu → đọc rộng ra để vẫn tới được (có giới hạn)
  const wantR = Math.max(saved?.active.r || 0, saved?.topLeft.r || 0);
  const wantC = Math.max(saved?.active.c || 0, saved?.topLeft.c || 0);
  const capR = Math.max(LIMIT_ROWS, Math.min(POS_MAX_ROWS, wantR + 60));
  const capC = Math.max(LIMIT_COLS, Math.min(POS_MAX_COLS, wantC + 10));
  // ô đang chọn có thể là ô trống ngay dưới / cạnh dữ liệu → vẫn dựng tới ô đó
  const keepR = saved && saved.active.r <= capR ? saved.active.r : 0;
  const keepC = saved && saved.active.c <= capC ? saved.active.c : 0;
  const nRows = Math.min(Math.max(allRows, keepR), capR), nCols = Math.min(Math.max(allCols, keepC), capC);

  // ô gộp
  const merges = Object.values(ws._merges || {}).map((m) => m.model || m).filter((m) => m && m.top);
  const coveredBy = new Map(); // "r:c" → ô chính
  const mergeAt = new Map();   // "r:c" ô chính → vùng gộp
  for (const m of merges) {
    mergeAt.set(`${m.top}:${m.left}`, m);
    for (let r = m.top; r <= m.bottom; r++) for (let c = m.left; c <= m.right; c++) if (r !== m.top || c !== m.left) coveredBy.set(`${r}:${c}`, `${m.top}:${m.left}`);
  }

  // đọc ô + tìm vùng có dữ liệu / định dạng (bỏ dòng, cột trống ở cuối)
  const raw = new Map();
  let lastRow = 0, lastCol = 0;
  for (let r = 1; r <= nRows; r++) {
    const row = ws.getRow(r);
    if (!row.cellCount) continue;
    for (let c = 1; c <= Math.min(row.cellCount, nCols); c++) {
      const cell = row.getCell(c);
      const content = cellContent(cell, SSF);
      if (content?.runs) content.runs = content.runs.map((x) => ({ text: x.text, css: fontCss(x.font, color) }));
      const st = cell.style || {};
      const fill = fillColor(st.fill, color);
      const hasBorder = !!(st.border && ["top", "left", "bottom", "right"].some((k) => st.border[k]?.style));
      if (!content && !fill && !hasBorder) continue;
      raw.set(`${r}:${c}`, { content, st, fill });
      lastRow = Math.max(lastRow, r);
      lastCol = Math.max(lastCol, c);
    }
  }
  for (const m of merges) { if (m.top <= nRows && m.left <= nCols && mergeAt.has(`${m.top}:${m.left}`) && raw.has(`${m.top}:${m.left}`)) { lastRow = Math.max(lastRow, Math.min(m.bottom, nRows)); lastCol = Math.max(lastCol, Math.min(m.right, nCols)); } }

  // ảnh chèn (vị trí theo ô neo + độ lệch EMU)
  const imgs = [];
  try {
    for (const im of ws.getImages?.() || []) {
      const media = wb.getImage(Number(im.imageId));
      const tl = im.range?.tl;
      if (!media?.buffer || !tl) continue;
      imgs.push({ media, tl, br: im.range.br, ext: im.range.ext });
      lastRow = Math.max(lastRow, Math.min(nRows, (tl.nativeRow ?? 0) + 1));
      lastCol = Math.max(lastCol, Math.min(nCols, (tl.nativeCol ?? 0) + 1));
    }
  } catch { /* tệp có ảnh lỗi → bỏ ảnh */ }
  if (lastRow && lastCol && keepR && keepC) { lastRow = Math.max(lastRow, keepR); lastCol = Math.max(lastCol, keepC); }

  const frozenRows = Math.min(saved?.frozenRows || 0, lastRow), frozenCols = Math.min(saved?.frozenCols || 0, lastCol);
  const cols = [];
  for (let c = 1; c <= lastCol; c++) {
    const col = ws.getColumn(c);
    cols.push({ c, width: col.hidden ? 0 : colPx(col.width || defW), hidden: !!col.hidden });
  }
  const rows = [];
  for (let r = 1; r <= lastRow; r++) {
    const row = ws.getRow(r);
    // dòng cố định: chiều cao đúng như tệp (không giãn theo chữ) → vị trí đứng yên tính sẵn được
    rows.push({ r, height: row.hidden ? 0 : rowPx(row.height || defH), fixed: !!row.height || r <= frozenRows, hidden: !!row.hidden });
  }
  // dòng / cột cố định: khoảng cách tới mép trên / trái của vùng đứng yên (px, chưa nhân phóng to)
  let frozenH = 0, frozenW = 0;
  for (const x of rows) if (x.r <= frozenRows && !x.hidden) { x.stick = frozenH; frozenH += x.height; }
  for (const x of cols) if (x.c <= frozenCols && !x.hidden) { x.stick = frozenW; frozenW += x.width; }
  const colW = new Map(cols.map((x) => [x.c, x.width]));
  const rowH = new Map(rows.map((x) => [x.r, x.height]));

  // viền: mỗi ô vẽ viền PHẢI + DƯỚI (lấy của chính ô hoặc viền trái/trên của ô kề) → không bị vẽ 2 lần
  const st = (r, c) => raw.get(`${r}:${c}`)?.st || {};
  const fillAt = (r, c) => raw.get(`${r}:${c}`)?.fill || null;
  const showGrid = view.showGridLines !== false;
  const GRID = "1px solid #d4d4d8";
  const edge = (own, other, filled) => own || other || (filled || !showGrid ? "1px solid transparent" : GRID);

  const cells = new Map();
  for (const { r } of rows) {
    for (const { c } of cols) {
      const key = `${r}:${c}`;
      if (coveredBy.has(key)) continue;
      const m = mergeAt.get(key);
      const bottom = m ? Math.min(m.bottom, lastRow) : r, right = m ? Math.min(m.right, lastCol) : c;
      const cur = raw.get(key);
      const s = cur?.st || {};
      const filled = !!cur?.fill;
      const rightB = edge(borderCss(st(r, right).border?.right, color), borderCss(st(r, right + 1).border?.left, color), filled || !!fillAt(r, right + 1));
      const bottomB = edge(borderCss(st(bottom, c).border?.bottom, color), borderCss(st(bottom + 1, c).border?.top, color), filled || !!fillAt(bottom + 1, c));
      const al = s.alignment || {};
      const content = cur?.content || null;
      const kind = content?.kind;
      const h = al.horizontal && al.horizontal !== "general" ? al.horizontal : kind === "number" ? "right" : kind === "bool" ? "center" : "left";
      let span = { rowSpan: 1, colSpan: 1, width: colW.get(c), height: rowH.get(r) };
      if (m) {
        let w = 0, hh = 0;
        for (let x = c; x <= right; x++) w += colW.get(x) || 0;
        for (let y = r; y <= bottom; y++) hh += rowH.get(y) || 0;
        span = { rowSpan: bottom - r + 1, colSpan: right - c + 1, width: w, height: hh };
      }
      // chữ không xuống dòng được tràn sang ô trống bên phải (như Excel)
      let overflow = false;
      if (content && !al.wrapText && h === "left" && !m) overflow = !raw.get(`${r}:${c + 1}`)?.content && !coveredBy.has(`${r}:${c + 1}`);
      cells.set(key, {
        ...span,
        content,
        css: {
          background: cur?.fill || undefined,
          borderRight: rightB,
          borderBottom: bottomB,
          borderTop: r === 1 ? edge(borderCss(s.border?.top, color), null, filled) : undefined,
          borderLeft: c === 1 ? edge(borderCss(s.border?.left, color), null, filled) : undefined,
          ...fontCss(s.font, color),
        },
        align: {
          h: h === "centerContinuous" || h === "distributed" ? "center" : h === "fill" ? "left" : h,
          v: al.vertical === "top" ? "flex-start" : al.vertical === "middle" || al.vertical === "center" ? "center" : al.vertical === "justify" || al.vertical === "distributed" ? "center" : "flex-end",
          wrap: !!al.wrapText || h === "justify",
          indent: al.indent ? al.indent * 9 : 0,
          rotate: al.textRotation === "vertical" ? "vertical" : al.textRotation === 90 ? "up" : al.textRotation === -90 || al.textRotation === 180 ? "down" : null,
        },
        overflow,
      });
    }
  }

  // toạ độ ảnh (px, gốc = ô A1)
  const colLeft = [0];
  for (let c = 1; c <= Math.max(lastCol, nCols) + 1; c++) colLeft[c] = colLeft[c - 1] + (colW.has(c) ? colW.get(c) : colPx(defW));
  const rowTop = [0];
  for (let r = 1; r <= Math.max(lastRow, nRows) + 1; r++) rowTop[r] = rowTop[r - 1] + (rowH.has(r) ? rowH.get(r) : rowPx(defH));
  const at = (a) => ({ x: (colLeft[a.nativeCol ?? 0] || 0) + (a.nativeColOff || 0) / EMU_PX, y: (rowTop[a.nativeRow ?? 0] || 0) + (a.nativeRowOff || 0) / EMU_PX });
  const images = imgs.map(({ media, tl, br, ext }) => {
    const p = at(tl);
    let w = ext?.width, h = ext?.height;
    if (br && br.nativeCol !== undefined) { const q = at(br); w = q.x - p.x; h = q.y - p.y; }
    const blob = new Blob([media.buffer], { type: `image/${media.extension === "jpg" ? "jpeg" : media.extension || "png"}` });
    return { url: URL.createObjectURL(blob), left: p.x, top: p.y, width: Math.max(4, w || 100), height: Math.max(4, h || 100) };
  }).filter((x) => x.top < (rowTop[lastRow] || 0) + 400);

  // ô đang chọn khi lưu (nằm trong ô gộp → ô chính của vùng gộp); chỉ giữ khi ô đó có trên trang đã dựng
  let active = null;
  if (saved && saved.active.r <= lastRow && saved.active.c <= lastCol) {
    const k = coveredBy.get(`${saved.active.r}:${saved.active.c}`);
    const [r, c] = (k || `${saved.active.r}:${saved.active.c}`).split(":").map(Number);
    active = { r, c };
  }

  return {
    name: ws.name,
    tabColor: color(props.tabColor),
    showGrid,
    zoom: view.zoomScale && view.zoomScale !== 100 ? view.zoomScale / 100 : 1,
    cols: cols.filter((x) => !x.hidden),
    rows: rows.filter((x) => !x.hidden),
    hiddenCols: new Set(cols.filter((x) => x.hidden).map((x) => x.c)),
    hiddenRows: new Set(rows.filter((x) => x.hidden).map((x) => x.r)),
    cells,
    images,
    width: cols.reduce((a, x) => a + x.width, 0),
    cut: allRows > nRows || allCols > nCols,
    limitRows: nRows, limitCols: nCols,
    empty: !lastRow || !lastCol,
    hasConditional: !!(ws.conditionalFormattings?.length),
    // vị trí đã lưu
    topLeft: saved ? saved.topLeft : null,
    active,
    ranges: active ? saved.ranges : [],
    frozenRows, frozenCols, frozenH, frozenW,
  };
}

/** Giải phóng URL ảnh khi đóng xem trước */
export function releaseWorkbook(book) {
  for (const s of book?.sheets || []) for (const im of s.images || []) URL.revokeObjectURL(im.url);
}

/* ------------------------------ Hiển thị ------------------------------ */
function CellText({ content }) {
  if (content.runs) {
    return content.runs.map((x, i) => <span key={i} style={x.css}>{x.text}</span>);
  }
  if (content.link) return <a href={content.link} target="_blank" rel="noreferrer" className="text-blue-700 underline">{content.text}</a>;
  return content.text;
}

const SEL_GREEN = "#107c41"; // màu viền ô đang chọn của Excel
const inRanges = (ranges, r, c) => ranges.some((g) => r >= g.top && r <= g.bottom && c >= g.left && c <= g.right);
const HEAD_ON = "bg-emerald-100 font-semibold text-emerald-800"; // số dòng / chữ cột của vùng đang chọn
const HEAD_OFF = "bg-slate-100 font-normal text-slate-500";

/** sticky = { rows, cols }: dòng / cột cố định có đứng yên không (tắt khi vùng cố định chiếm quá nửa khung) */
function Sheet({ sheet, zoom, sticky }) {
  const totalW = HEAD_W + sheet.width;
  const ranges = sheet.ranges; // parseSheet luôn trả mảng
  const act = sheet.active;
  // chỉ tô nhạt khi chọn NHIỀU ô (1 ô thì chỉ viền xanh như Excel)
  const multi = ranges.length > 1 || ranges.some((g) => g.bottom > g.top || g.right > g.left);
  const selRows = useMemo(() => new Set(sheet.rows.filter((x) => ranges.some((g) => x.r >= g.top && x.r <= g.bottom)).map((x) => x.r)), [sheet, ranges]);
  const selCols = useMemo(() => new Set(sheet.cols.filter((x) => ranges.some((g) => x.c >= g.left && x.c <= g.right)).map((x) => x.c)), [sheet, ranges]);
  const stickRow = (row) => sticky.rows && row.stick !== undefined;
  const stickCol = (col) => sticky.cols && col.stick !== undefined;
  return (
    <div className="relative inline-block min-w-full bg-white" style={{ zoom }}>
      <table className="select-text" style={{ borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed", width: totalW, fontFamily: 'Calibri, Carlito, Arial, sans-serif', fontSize: "14.67px", color: "#000" }}>
        <colgroup>
          <col style={{ width: HEAD_W }} />
          {sheet.cols.map((c) => <col key={c.c} style={{ width: c.width }} />)}
        </colgroup>
        <thead>
          <tr style={{ height: HEAD_H }}>
            <th className="sticky left-0 top-0 z-30 border-b border-r border-slate-300 bg-slate-100" />
            {sheet.cols.map((c) => (
              <th key={c.c} data-col={c.c} className={cn("sticky top-0 overflow-hidden border-b border-r border-slate-300 text-center text-[11px]", selCols.has(c.c) ? HEAD_ON : HEAD_OFF)}
                style={{ fontFamily: "system-ui, sans-serif", zIndex: stickCol(c) ? 25 : 20, left: stickCol(c) ? HEAD_W + c.stick : undefined }}>
                {colName(c.c)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sheet.rows.map((row) => (
            <tr key={row.r} style={{ height: row.height }}>
              <th data-row={row.r} className={cn("sticky left-0 border-b border-r border-slate-300 text-center text-[11px]", selRows.has(row.r) ? HEAD_ON : HEAD_OFF)}
                style={{ fontFamily: "system-ui, sans-serif", zIndex: stickRow(row) ? 15 : 10, top: stickRow(row) ? HEAD_H + row.stick : undefined }}>{row.r}</th>
              {sheet.cols.map((col) => {
                const cell = sheet.cells.get(`${row.r}:${col.c}`);
                if (!cell) return null; // ô nằm trong vùng gộp
                const rowSpan = Math.max(1, [...Array(cell.rowSpan)].filter((_, i) => !sheet.hiddenRows.has(row.r + i)).length);
                const colSpan = Math.max(1, [...Array(cell.colSpan)].filter((_, i) => !sheet.hiddenCols.has(col.c + i)).length);
                const a = cell.align;
                const fixedH = row.fixed || cell.rowSpan > 1;
                const inner = {
                  display: "flex", flexDirection: "column", justifyContent: a.v, textAlign: a.h,
                  height: fixedH ? Math.max(0, cell.height - 1) : undefined, minHeight: fixedH ? undefined : Math.max(0, cell.height - 1),
                  padding: `0 2px 0 ${2 + a.indent}px`, whiteSpace: a.wrap ? "pre-wrap" : "pre", overflowWrap: a.wrap ? "anywhere" : undefined,
                  overflow: cell.overflow ? "visible" : "hidden", lineHeight: 1.2,
                };
                if (a.rotate) { inner.writingMode = "vertical-rl"; inner.alignItems = "center"; if (a.rotate === "up") inner.transform = "rotate(180deg)"; }
                const sr = stickRow(row), sc = stickCol(col);
                const isActive = !!act && act.r === row.r && act.c === col.c;
                const style = { ...cell.css, padding: 0, verticalAlign: "top", boxSizing: "border-box", overflow: cell.overflow ? "visible" : "hidden", position: cell.overflow ? "relative" : undefined };
                if (sr || sc) {
                  // ô thuộc dòng / cột cố định: đứng yên khi cuộn, nền trắng che phần cuộn bên dưới
                  Object.assign(style, { position: "sticky", top: sr ? HEAD_H + row.stick : undefined, left: sc ? HEAD_W + col.stick : undefined, zIndex: sr && sc ? 7 : sr ? 6 : 5, background: cell.css.background || "#fff" });
                }
                if (isActive) style.boxShadow = `inset 0 0 0 2px ${SEL_GREEN}`;
                else if (multi && inRanges(ranges, row.r, col.c)) style.boxShadow = "inset 0 0 0 9999px rgba(16, 124, 65, 0.12)";
                return (
                  <td key={col.c} data-cell={`${row.r}:${col.c}`} rowSpan={rowSpan > 1 ? rowSpan : undefined} colSpan={colSpan > 1 ? colSpan : undefined} style={style}>
                    <div style={inner}>{cell.content ? <span><CellText content={cell.content} /></span> : null}</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {sheet.images.map((im, i) => (
        <img key={i} src={im.url} alt="" draggable={false} className="pointer-events-none absolute"
          style={{ left: HEAD_W + im.left, top: HEAD_H + im.top, width: im.width, height: im.height }} />
      ))}
    </div>
  );
}

/**
 * Cuộn khung tới vị trí đã lưu của trang tính: topLeft = ô góc trái-trên lúc lưu (null = giữ chỗ đang cuộn),
 * rồi bảo đảm ô đang chọn nằm trong phần nhìn thấy (điện thoại hẹp hơn cửa sổ Excel → đưa ô lên khoảng 1/3 khung).
 * Đo bằng vị trí thật trong trang (đã tính phóng to + dòng / cột cố định).
 */
function placeView(sc, sheet, sticky, zoom, topLeft) {
  const rowTh = (r) => sc.querySelector(`th[data-row="${r}"]`);
  const colTh = (c) => sc.querySelector(`th[data-col="${c}"]`);
  const isStuckRow = (r) => sticky.rows && r <= sheet.frozenRows;
  const isStuckCol = (c) => sticky.cols && c <= sheet.frozenCols;
  if (topLeft) {
    sc.scrollTop = 0;
    sc.scrollLeft = 0;
    // dòng / cột đầu tiên cuộn được (sau dòng / cột cố định) đang nằm sát mép vùng đứng yên → lấy làm mốc 0
    const firstRow = sheet.rows.find((x) => !isStuckRow(x.r)), firstCol = sheet.cols.find((x) => !isStuckCol(x.c));
    const row = firstRow && sheet.rows.find((x) => x.r >= Math.max(topLeft.r, firstRow.r));
    const col = firstCol && sheet.cols.find((x) => x.c >= Math.max(topLeft.c, firstCol.c));
    const y = row && rowTh(row.r)?.getBoundingClientRect().top, y0 = firstRow && rowTh(firstRow.r)?.getBoundingClientRect().top;
    const x = col && colTh(col.c)?.getBoundingClientRect().left, x0 = firstCol && colTh(firstCol.c)?.getBoundingClientRect().left;
    if (y != null && y0 != null) sc.scrollTop = Math.max(0, y - y0);
    if (x != null && x0 != null) sc.scrollLeft = Math.max(0, x - x0);
  }
  const a = sheet.active;
  const el = a && sc.querySelector(`td[data-cell="${a.r}:${a.c}"]`);
  if (!el) return null;
  const b = sc.getBoundingClientRect(), r = el.getBoundingClientRect();
  // mép dưới / phải của vùng đứng yên (chữ cột A B C + dòng cố định; số dòng + cột cố định)
  const stuckTop = (HEAD_H + (sticky.rows ? sheet.frozenH : 0)) * zoom;
  const stuckLeft = (HEAD_W + (sticky.cols ? sheet.frozenW : 0)) * zoom;
  const top = r.top - b.top, left = r.left - b.left;
  if (!isStuckRow(a.r) && (top < stuckTop || top + r.height > sc.clientHeight)) {
    sc.scrollTop += top - stuckTop - Math.max(0, (sc.clientHeight - stuckTop - r.height) / 3);
  }
  if (!isStuckCol(a.c) && (left < stuckLeft || left + r.width > sc.clientWidth)) {
    sc.scrollLeft += left - stuckLeft - Math.max(0, Math.min(80, (sc.clientWidth - stuckLeft - r.width) / 4));
  }
  return el;
}

/** nháy nền ô đang chọn để mắt bắt được ngay */
function flash(el) {
  try {
    el.animate([{ backgroundColor: "rgba(16, 124, 65, 0.35)" }, { backgroundColor: "rgba(16, 124, 65, 0)" }], { duration: 1400, easing: "ease-out" });
  } catch { /* trình duyệt cũ không có Web Animations */ }
}

export default function ExcelView({ book }) {
  const [tab, setTab] = useState(() => Math.min(book.activeIndex || 0, Math.max(0, book.sheets.length - 1)));
  const sheet = book.sheets[tab] || book.sheets[0];
  const [zoom, setZoom] = useState(() => sheet?.zoom || 1);
  const [size, setSize] = useState(null); // kích thước khung cuộn
  const scroller = useRef(null);
  const tabsRef = useRef(null);
  const pending = useRef(true); // còn phải cuộn tới vị trí đã lưu của trang tính đang mở

  // đo khung (đổi kích thước cửa sổ / xoay điện thoại → tính lại có cho dòng cố định đứng yên không)
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return undefined;
    const update = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    update();
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // vùng cố định chiếm quá nửa khung (điện thoại) → cho cuộn như dòng thường, kẻo không còn chỗ xem dữ liệu
  const sticky = useMemo(() => ({
    rows: !!sheet && sheet.frozenRows > 0 && !!size && (HEAD_H + sheet.frozenH) * zoom <= size.h * 0.5,
    cols: !!sheet && sheet.frozenCols > 0 && !!size && (HEAD_W + sheet.frozenW) * zoom <= size.w * 0.5,
  }), [sheet, size, zoom]);

  // đổi trang tính → về mức phóng to của trang tính đó + cuộn tới vị trí đã lưu
  useLayoutEffect(() => {
    setZoom(sheet?.zoom || 1);
    pending.current = true;
    // tab đang mở nằm khuất trong thanh tab (12 tháng trên điện thoại) → kéo vào giữa
    const bar = tabsRef.current, btn = bar?.children[tab];
    if (bar && btn) bar.scrollLeft = Math.max(0, btn.offsetLeft - (bar.clientWidth - btn.offsetWidth) / 2);
  }, [sheet, tab]);

  useLayoutEffect(() => {
    const sc = scroller.current;
    if (!pending.current || !sheet || !size || !sc || sheet.empty) return;
    if (zoom !== (sheet.zoom || 1)) return; // chờ lần dựng với đúng mức phóng to
    pending.current = false;
    const el = placeView(sc, sheet, sticky, zoom, sheet.topLeft || { r: 1, c: 1 });
    if (el && !(sheet.active.r === 1 && sheet.active.c === 1)) flash(el);
  }, [sheet, zoom, size, sticky]);

  const goActive = useCallback(() => {
    const sc = scroller.current;
    if (!sc || !sheet?.active) return;
    const el = placeView(sc, sheet, sticky, zoom, null);
    if (el) flash(el);
  }, [sheet, sticky, zoom]);

  const pct = Math.round(zoom * 100);
  const notes = useMemo(() => [
    sheet?.cut && `Chỉ hiện ${sheet.limitRows || LIMIT_ROWS} dòng × ${sheet.limitCols || LIMIT_COLS} cột đầu`,
    sheet?.hasConditional && "Định dạng có điều kiện không hiện",
  ].filter(Boolean), [sheet]);
  const activeAddr = sheet?.active ? `${colName(sheet.active.c)}${sheet.active.r}` : null;

  if (!sheet) return <p className="p-6 text-center text-sm text-slate-400">Tệp không có trang tính nào đang hiện</p>;
  return (
    <div className="flex h-full flex-col bg-white" data-excel-view data-active-sheet={sheet.name}>
      <div ref={scroller} className="min-h-0 flex-1 overflow-auto bg-white">
        {sheet.empty ? <p className="p-6 text-center text-sm text-slate-400">Trang tính trống</p> : <Sheet sheet={sheet} zoom={zoom} sticky={sticky} />}
      </div>
      {/* thanh dưới như Excel: tab trang tính (có màu tab) + ô đang chọn khi lưu + phóng to/thu nhỏ */}
      <div className="flex shrink-0 items-center gap-2 border-t border-slate-300 bg-slate-100 px-2 py-1">
        <div ref={tabsRef} className="relative flex min-w-0 flex-1 gap-0.5 overflow-x-auto">
          {book.sheets.map((s, i) => (
            <button key={`${s.name}${i}`} type="button" onClick={() => setTab(i)}
              className={cn("shrink-0 rounded-b-md border-b-[3px] px-3 py-1 text-xs", i === tab ? "bg-white font-semibold text-emerald-700 shadow-sm" : "text-slate-600 hover:bg-white/60")}
              style={{ borderBottomColor: s.tabColor || (i === tab ? "#047857" : "transparent") }}>
              {s.name}
            </button>
          ))}
        </div>
        {activeAddr && activeAddr !== "A1" && (
          <button type="button" onClick={goActive} data-goto-active
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-0.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
            title="Ô đang chọn khi lưu tệp lần cuối — bấm để quay lại">
            <Crosshair className="h-3.5 w-3.5" /> {activeAddr}
          </button>
        )}
        {notes.length > 0 && <span className="hidden text-[11px] text-amber-700 sm:inline">{notes.join(" · ")} — tải về để xem đủ</span>}
        <div className="flex shrink-0 items-center gap-1 text-xs text-slate-600">
          <button type="button" className="rounded p-1 hover:bg-white" onClick={() => setZoom((z) => Math.max(0.3, Math.round((z - 0.1) * 10) / 10))} title="Thu nhỏ"><Minus className="h-3.5 w-3.5" /></button>
          <button type="button" className="w-11 rounded py-0.5 text-center hover:bg-white" onClick={() => setZoom(1)} title="Về 100%">{pct}%</button>
          <button type="button" className="rounded p-1 hover:bg-white" onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.1) * 10) / 10))} title="Phóng to"><Plus className="h-3.5 w-3.5" /></button>
        </div>
      </div>
    </div>
  );
}
