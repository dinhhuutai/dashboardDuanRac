// Mô hình bản đồ xưởng dạng lưới ô (như Excel) — bản frontend của ApiDuAnRac/src/IncidentManagement/rules.js normalizeMap / assetTone.
//   Lưu:   { cells: [[dòng, cột, số ô, loại]], shapes: [{ id, kind: zone|label|asset, x, y, w, h, text, color, assetId }] }
//   Trong trình sửa: cells là object { "x,y": loại } để tô / tẩy từng ô; lúc lưu nén lại thành đoạn liền nhau trên mỗi dòng.

export const CELL = 24;  // 1 ô = 24 đơn vị SVG (zoom 1 = 24 px)
export const HEAD = 22;  // dải tên cột (A, B, C…) / số dòng (1, 2, 3…) như Excel

/** Loại ô tô được — khớp rules.PAINTS ở backend */
export const PAINTS = {
  wall: { label: "Tường", color: "#334155" },
  door: { label: "Cửa", color: "#b45309" },
  window: { label: "Cửa sổ", color: "#7dd3fc" },
  aisle: { label: "Lối đi", color: "#fde68a" },
  pillar: { label: "Cột", color: "#64748b" },
  stairs: { label: "Cầu thang", color: "#c4b5fd" },
  exit: { label: "Lối thoát hiểm", color: "#4ade80" },
};

export const ZONE_COLORS = ["#2563eb", "#0891b2", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#7c3aed", "#64748b"];

/** Màu thiết bị theo sự cố (rules.assetTone) — luôn kèm chú thích chữ trên trang */
export const TONES = {
  red: { label: "Có sự cố chưa xong", fill: "#ef4444", stroke: "#b91c1c", text: "#ffffff" },
  amber: { label: "Chờ xác nhận", fill: "#f59e0b", stroke: "#b45309", text: "#ffffff" },
  green: { label: "Không có sự cố", fill: "#22c55e", stroke: "#15803d", text: "#ffffff" },
  gray: { label: "Ngừng sử dụng", fill: "#cbd5e1", stroke: "#94a3b8", text: "#334155" },
  edit: { label: "", fill: "#ffffff", stroke: "#2563eb", text: "#1e3a8a" },
};

/** Tên cột kiểu Excel: 0 → A, 25 → Z, 26 → AA */
export function colName(i) {
  let s = "";
  let n = i + 1;
  while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); }
  return s;
}
/** Ô → "B7" */
export const cellName = (x, y) => `${colName(x)}${y + 1}`;

export const cellKey = (x, y) => `${x},${y}`;

/** [[y, x, len, loại]] → { "x,y": loại } */
export function decodeCells(runs) {
  const out = {};
  for (const r of runs || []) {
    if (!Array.isArray(r) || r.length !== 4) continue;
    const [y, x, len, code] = r;
    for (let i = 0; i < len; i++) out[cellKey(x + i, y)] = code;
  }
  return out;
}

/** { "x,y": loại } → [[y, x, len, loại]] (gộp ô liền nhau cùng loại trên 1 dòng; bỏ ô ngoài khung) */
export function encodeCells(cells, cols, rows) {
  const byRow = new Map();
  for (const [k, code] of Object.entries(cells)) {
    const [x, y] = k.split(",").map(Number);
    if (x < 0 || y < 0 || x >= cols || y >= rows) continue;
    if (!byRow.has(y)) byRow.set(y, []);
    byRow.get(y).push([x, code]);
  }
  const runs = [];
  for (const y of [...byRow.keys()].sort((a, b) => a - b)) {
    const list = byRow.get(y).sort((a, b) => a[0] - b[0]);
    let start = null;
    for (let i = 0; i <= list.length; i++) {
      const cur = list[i];
      if (start && cur && cur[0] === start.x + start.len && cur[1] === start.code) { start.len += 1; continue; }
      if (start) runs.push([y, start.x, start.len, start.code]);
      start = cur ? { x: cur[0], len: 1, code: cur[1] } : null;
    }
  }
  return runs;
}

/** Hình chữ nhật từ 2 ô (kéo chuột) → { x, y, w, h } */
export const rectOf = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x) + 1, h: Math.abs(a.y - b.y) + 1 });

/** Giữ hình trong khung */
export function clampShape(s, cols, rows) {
  const w = Math.max(1, Math.min(s.w, cols));
  const h = Math.max(1, Math.min(s.h, rows));
  return { ...s, w, h, x: Math.max(0, Math.min(s.x, cols - w)), y: Math.max(0, Math.min(s.y, rows - h)) };
}

export const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Bản đồ trống mới */
export const emptyMap = () => ({ name: "Xưởng mới", description: "", cols: 60, rows: 40, sortOrder: 0, cells: {}, shapes: [] });
