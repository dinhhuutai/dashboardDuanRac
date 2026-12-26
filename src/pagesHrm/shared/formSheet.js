// In / xuất Excel phiếu tăng ca theo đúng mẫu giấy "BẢNG KẾ HOẠCH TĂNG CA" (IQ-THLA-TH-019.B2) + xuất Excel bảng tổng hợp.
// Làm hết trên trình duyệt (xlsx-js-style tải lười) — không tốn tài nguyên server.
import { ACTUAL, FORM, FORM_COLUMNS, STATUS, fmtFull, fmtNum, formCell, linePeople, planCode } from "./meta";

const dmy = (s) => (s ? String(s).slice(0, 10).split("-").reverse().join("/") : "");
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const safeName = (s) => String(s).replace(/[\\/:*?"<>|]+/g, "_").slice(0, 120);
/** "THỜI GIAN 작업시간" → ["THỜI GIAN", "작업시간"] */
const splitGroup = (g) => { const i = g.lastIndexOf(" "); return [g.slice(0, i), g.slice(i + 1)]; };

/** Người ký 4 ô = người đã duyệt 4 cấp (Tổ trưởng · Trưởng bộ phận · TP Sản xuất · Lãnh đạo); chưa duyệt → để trống ký tay.
 *  Phiếu cũ (trước 4 cấp — không có cấp 1): ô Tổ trưởng = người lập. */
export function signerInfo(plan) {
  const step = (n) => {
    if (!plan.approvals) return { name: "", when: "", note: "" };
    const rows = (plan.approvals || []).filter((a) => Number(a.stepNo) === n);
    if (!rows.length) return { name: "", when: "", note: "Không có cấp này" };
    const done = rows.filter((a) => a.status === "approved");
    if (done.length) return { name: done.map((a) => a.fullName).join(", "), when: done[done.length - 1].actedAt, note: "Đã duyệt" };
    const pend = rows.find((a) => a.status === "pending");
    return { name: "", when: "", note: pend ? `Chờ ${pend.fullName}` : "" };
  };
  const hasLeader = (plan.approvals || []).some((a) => Number(a.stepNo) === 1);
  return [
    hasLeader || !plan.approvals ? step(1) : { name: plan.creatorName || "", when: plan.submittedAt || plan.createdAt, note: "Người lập" },
    step(2), step(3), step(4),
  ];
}

/** Số của dòng TỔNG CỘNG (cột có sum) */
function totalsOf(lines) {
  const out = {};
  for (const c of FORM_COLUMNS) {
    if (!c.sum) continue;
    let s = 0;
    let has = false;
    for (const l of lines) {
      const v = c.key === "requiredPeople" ? linePeople(l) : l[c.key];
      if (v !== null && v !== undefined && v !== "") { s += Number(v) || 0; has = true; }
    }
    out[c.key] = has ? s : "";
  }
  return out;
}
const showCell = (l, c) => {
  const v = formCell(l, c.key);
  return c.num && v !== "" ? fmtNum(v) : v;
};

/* =================================== IN (HTML A4 ngang) =================================== */

export function planPrintHtml(plan) {
  const lines = plan.lines || [];
  const groups = [];
  for (const c of FORM_COLUMNS) {
    const last = groups[groups.length - 1];
    if (c.group && last?.group === c.group) last.span++;
    else groups.push({ group: c.group, span: 1, col: c });
  }
  const tot = totalsOf(lines);
  const firstSum = FORM_COLUMNS.findIndex((c) => c.sum);
  const signers = signerInfo(plan);
  const head1 = groups.map((g) => (g.group
    ? `<th colspan="${g.span}">${esc(splitGroup(g.group)[0])}<br><small>${esc(splitGroup(g.group)[1])}</small></th>`
    : `<th rowspan="2" style="width:${g.col.w * 0.55}%">${esc(g.col.vi)}<br><small>${esc(g.col.ko)}</small></th>`)).join("");
  const head2 = FORM_COLUMNS.filter((c) => c.group).map((c) => `<th style="width:${c.w * 0.55}%">${esc(c.vi)}<br><small>${esc(c.ko)}</small></th>`).join("");
  const minRows = Math.max(lines.length, 8);
  const body = Array.from({ length: minRows }, (_, i) => {
    const l = lines[i];
    return `<tr>${FORM_COLUMNS.map((c) => `<td class="${c.num ? "n" : ""}">${l ? esc(showCell(l, c)) : "&nbsp;"}</td>`).join("")}</tr>`;
  }).join("");
  const totalRow = `<tr class="tot"><td colspan="${firstSum}">${esc(FORM.total)}</td>${FORM_COLUMNS.slice(firstSum).map((c) => `<td class="n">${c.sum ? esc(tot[c.key] === "" ? "" : fmtNum(tot[c.key])) : ""}</td>`).join("")}</tr>`;
  const sign = signers.map((s, i) => `<td><div class="st">${esc(FORM.signers[i])}</div><div class="sn">${esc(s.name)}</div><div class="sw">${esc(s.name ? `${s.note} ${s.when ? fmtFull(s.when) : ""}` : s.note)}</div></td>`).join("");
  const status = STATUS[plan.status]?.label || plan.status;
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${esc(planCode(plan.planId))} - Bảng kế hoạch tăng ca</title>
<style>
@page { size: A4 landscape; margin: 8mm; }
* { box-sizing: border-box; }
body { font-family: Arial, "Malgun Gothic", sans-serif; font-size: 9.5px; color: #000; margin: 0; }
table { border-collapse: collapse; width: 100%; }
.hd td { border: 1px solid #000; padding: 4px 6px; vertical-align: middle; }
.co { font-weight: bold; text-align: center; width: 18%; font-size: 10px; }
.ti { text-align: center; font-size: 17px; font-weight: bold; letter-spacing: .5px; }
.ti small { display: block; font-size: 12px; font-weight: normal; }
.cd { width: 18%; font-size: 9px; line-height: 1.6; }
.info { margin: 5px 0; display: flex; gap: 22px; font-size: 10.5px; }
.grid th, .grid td { border: 1px solid #000; padding: 3px 3px; word-break: break-word; }
.grid th { background: #f2f2f2; font-size: 8.5px; font-weight: bold; text-align: center; vertical-align: middle; }
.grid th small { font-weight: normal; font-size: 7.5px; }
.grid td { height: 22px; vertical-align: middle; }
.grid td.n { text-align: right; white-space: nowrap; }
.grid tr.tot td { font-weight: bold; background: #fafafa; text-align: center; }
.grid tr.tot td.n { text-align: right; }
.sg { margin-top: 8px; table-layout: fixed; }
.sg td { border: 1px solid #000; text-align: center; vertical-align: top; height: 78px; padding: 3px; }
.st { font-weight: bold; font-size: 9px; border-bottom: 1px solid #000; padding-bottom: 3px; margin: 0 -3px; }
.sn { margin-top: 26px; font-weight: bold; font-size: 10.5px; }
.sw { font-size: 8px; color: #333; margin-top: 2px; }
.ft { margin-top: 4px; font-size: 8px; color: #444; display: flex; justify-content: space-between; }
tr { page-break-inside: avoid; }
</style></head><body>
<table class="hd"><tr>
  <td class="co">${FORM.company.map(esc).join("<br>")}</td>
  <td class="ti">${esc(FORM.title)}<small>${esc(FORM.titleKo)}</small></td>
  <td class="cd">Mã số: ${esc(FORM.code)}<br>Số phiếu: ${esc(planCode(plan.planId))}<br>Ngày lập: ${esc(dmy(plan.createdAt))}</td>
</tr></table>
<div class="info">
  <span>Ngày tăng ca: <b>${esc(dmy(plan.workDate))}</b></span>
  <span>Bộ phận: <b>${esc(plan.departmentName || "")}</b></span>
  ${plan.teamName ? `<span>Tổ: <b>${esc(plan.teamName)}</b></span>` : ""}
  <span>Người lập: <b>${esc(plan.creatorName || "")}</b></span>
  ${plan.note ? `<span>Ghi chú: ${esc(plan.note)}</span>` : ""}
</div>
<table class="grid"><thead><tr>${head1}</tr><tr>${head2}</tr></thead><tbody>${body}${totalRow}</tbody></table>
<table class="sg"><tr>${sign}</tr></table>
<div class="ft"><span>Trạng thái: ${esc(status)}${ACTUAL.includes(plan.status) ? ` · SL thực hiện / số người theo báo thực hiện${plan.reportedByName ? ` của ${esc(plan.reportedByName)}` : ""}` : ""}${plan.confirmNote ? ` · QL: ${esc(plan.confirmNote)}` : ""}</span><span>In từ NOIBO lúc ${esc(fmtFull(new Date().toISOString()))}</span></div>
</body></html>`;
}

/** In bằng khung ẩn (hộp in của trình duyệt → In hoặc Lưu PDF) */
export function printHtml(html) {
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  document.body.appendChild(f);
  const doc = f.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  const go = () => {
    try { f.contentWindow.focus(); f.contentWindow.print(); } catch { /* bỏ qua */ }
    window.focus();
    setTimeout(() => f.remove(), 60000);
  };
  if (doc.readyState === "complete") setTimeout(go, 50);
  else f.onload = go;
}

/* =================================== EXCEL THEO MẪU GIẤY =================================== */

const B = { style: "thin", color: { rgb: "000000" } };
const BORDER = { top: B, bottom: B, left: B, right: B };
const sx = (extra = {}) => ({ border: BORDER, alignment: { vertical: "center", wrapText: true, ...(extra.alignment || {}) }, font: { name: "Arial", sz: 10, ...(extra.font || {}) }, ...(extra.fill ? { fill: extra.fill } : {}) });
const HEAD = sx({ font: { bold: true, sz: 9 }, alignment: { horizontal: "center" }, fill: { fgColor: { rgb: "F2F2F2" } } });

/** Thêm 1 trang tính "mẫu giấy" cho 1 phiếu vào workbook */
function addFormSheet(XLSX, wb, plan, sheetName) {
  const n = FORM_COLUMNS.length;
  const lines = plan.lines || [];
  const rows = [];
  const merges = [];
  const blankRow = () => Array.from({ length: n }, () => ({ v: "", t: "s", s: sx() }));
  const m = (r1, c1, r2, c2) => merges.push({ s: { r: r1, c: c1 }, e: { r: r2, c: c2 } });

  // 0–1: tên công ty | tiêu đề | mã mẫu
  const r0 = blankRow();
  const r1 = blankRow();
  r0[0] = { v: FORM.company.join("\n"), t: "s", s: sx({ font: { bold: true }, alignment: { horizontal: "center" } }) };
  r0[3] = { v: `${FORM.title}\n${FORM.titleKo}`, t: "s", s: sx({ font: { bold: true, sz: 16 }, alignment: { horizontal: "center" } }) };
  r0[n - 3] = { v: `Mã số: ${FORM.code}\nSố phiếu: ${planCode(plan.planId)}\nNgày lập: ${dmy(plan.createdAt)}`, t: "s", s: sx({ font: { sz: 9 } }) };
  rows.push(r0, r1);
  m(0, 0, 1, 2); m(0, 3, 1, n - 4); m(0, n - 3, 1, n - 1);
  // 2: thông tin
  const info = [`Ngày tăng ca: ${dmy(plan.workDate)}`, `Bộ phận: ${plan.departmentName || ""}`, plan.teamName && `Tổ: ${plan.teamName}`, `Người lập: ${plan.creatorName || ""}`, plan.note && `Ghi chú: ${plan.note}`].filter(Boolean).join("     ");
  rows.push([{ v: info, t: "s", s: { font: { name: "Arial", sz: 10, bold: true }, alignment: { vertical: "center" } } }, ...Array(n - 1).fill({ v: "", t: "s" })]);
  m(2, 0, 2, n - 1);
  // 3–4: tiêu đề cột (nhóm gộp ngang, cột lẻ gộp dọc)
  const h1 = blankRow().map(() => ({ v: "", t: "s", s: HEAD }));
  const h2 = blankRow().map(() => ({ v: "", t: "s", s: HEAD }));
  FORM_COLUMNS.forEach((c, i) => {
    if (c.group) {
      h2[i] = { v: `${c.vi}\n${c.ko}`, t: "s", s: HEAD };
      if (FORM_COLUMNS[i - 1]?.group !== c.group) {
        let j = i;
        while (FORM_COLUMNS[j + 1]?.group === c.group) j++;
        h1[i] = { v: splitGroup(c.group).join("\n"), t: "s", s: HEAD };
        m(3, i, 3, j);
      }
    } else {
      h1[i] = { v: `${c.vi}\n${c.ko}`, t: "s", s: HEAD };
      m(3, i, 4, i);
    }
  });
  rows.push(h1, h2);
  // dòng dữ liệu (tối thiểu 8 dòng như mẫu giấy)
  const start = rows.length;
  for (let i = 0; i < Math.max(lines.length, 8); i++) {
    const l = lines[i];
    rows.push(FORM_COLUMNS.map((c) => {
      const v = l ? formCell(l, c.key) : "";
      if (c.num && v !== "" && v !== null) return { v: Number(v), t: "n", z: "#,##0.##", s: sx({ alignment: { horizontal: "right" } }) };
      return { v: v ?? "", t: "s", s: sx() };
    }));
  }
  // TỔNG CỘNG
  const tot = totalsOf(lines);
  const firstSum = FORM_COLUMNS.findIndex((c) => c.sum);
  const tr = blankRow().map(() => ({ v: "", t: "s", s: sx({ font: { bold: true } }) }));
  tr[0] = { v: FORM.total, t: "s", s: sx({ font: { bold: true }, alignment: { horizontal: "center" } }) };
  FORM_COLUMNS.forEach((c, i) => {
    if (c.sum && tot[c.key] !== "") tr[i] = { v: tot[c.key], t: "n", z: "#,##0.##", s: sx({ font: { bold: true }, alignment: { horizontal: "right" } }) };
  });
  const totR = rows.length;
  rows.push(tr);
  m(totR, 0, totR, firstSum - 1);
  // ô ký: 4 ô chia đều bề ngang
  rows.push(Array(n).fill({ v: "", t: "s" }));
  const sR = rows.length;
  const s1 = blankRow();
  const s2 = blankRow();
  const cuts = [0, Math.round(n / 4), Math.round(n / 2), Math.round((3 * n) / 4), n];
  signerInfo(plan).forEach((s, i) => {
    s1[cuts[i]] = { v: FORM.signers[i], t: "s", s: sx({ font: { bold: true, sz: 9 }, alignment: { horizontal: "center" } }) };
    s2[cuts[i]] = { v: s.name ? `\n\n${s.name}\n${s.note}${s.when ? ` ${fmtFull(s.when)}` : ""}` : `\n\n\n${s.note}`, t: "s", s: sx({ alignment: { horizontal: "center", vertical: "bottom" } }) };
    m(sR, cuts[i], sR, cuts[i + 1] - 1);
    m(sR + 1, cuts[i], sR + 1, cuts[i + 1] - 1);
  });
  rows.push(s1, s2);

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!merges"] = merges;
  ws["!cols"] = FORM_COLUMNS.map((c) => ({ wch: c.w + 2 }));
  ws["!rows"] = rows.map((_, i) => ({ hpt: i < 2 ? 26 : i === 3 || i === 4 ? 30 : i === sR + 1 ? 70 : i >= start && i < totR ? 22 : 18 }));
  ws["!margins"] = { left: 0.25, right: 0.25, top: 0.3, bottom: 0.3, header: 0.1, footer: 0.1 };
  ws["!pageSetup"] = { orientation: "landscape", paperSize: 9, fitToWidth: 1 };
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
}

/** Xuất 1 phiếu ra Excel theo mẫu giấy */
export async function exportPlanExcel(plan) {
  const XLSX = await import("xlsx-js-style");
  const wb = XLSX.utils.book_new();
  addFormSheet(XLSX, wb, plan, planCode(plan.planId));
  XLSX.writeFile(wb, safeName(`${planCode(plan.planId)} - Ke hoach tang ca ${dmy(plan.workDate).replace(/\//g, "-")}.xlsx`));
}

/* =================================== EXCEL BẢNG TỔNG HỢP =================================== */

const HDR = { font: { bold: true, color: { rgb: "FFFFFF" } }, fill: { fgColor: { rgb: "1D4ED8" } }, alignment: { vertical: "center", wrapText: true }, border: BORDER };
const CELL = { alignment: { vertical: "top", wrapText: true }, border: { bottom: { style: "hair", color: { rgb: "BBBBBB" } } } };

function addTable(XLSX, wb, name, cols, rows, { title } = {}) {
  const head = cols.map(([h]) => ({ v: h, t: "s", s: HDR }));
  const body = rows.map((r) => cols.map(([, , f, num]) => {
    const v = f(r);
    return num && v !== "" && v !== null && v !== undefined && !Number.isNaN(Number(v))
      ? { v: Number(v), t: "n", z: "#,##0.##", s: CELL }
      : { v: v ?? "", t: "s", s: CELL };
  }));
  const aoa = title ? [[{ v: title, t: "s", s: { font: { bold: true, sz: 13 } } }], [], head, ...body] : [head, ...body];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  const hr = title ? 2 : 0;
  ws["!cols"] = cols.map(([, w]) => ({ wch: w }));
  if (body.length) ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: hr, c: 0 }, e: { r: hr + body.length, c: cols.length - 1 } }) };
  ws["!freeze"] = { xSplit: 0, ySplit: hr + 1 };
  XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
}

/**
 * Xuất tổng hợp: Tổng quan · Theo ngày · Theo tổ · Theo nhân viên · Chi tiết (mỗi dòng phiếu) · (tuỳ chọn) mỗi phiếu 1 trang mẫu giấy
 * @param data kết quả GET /api/hr/report
 */
export async function exportReportExcel(data, { withForms = false, scopeText = "" } = {}) {
  const XLSX = await import("xlsx-js-style");
  const wb = XLSX.utils.book_new();
  const period = `${dmy(data.from)} – ${dmy(data.to)}`;
  const t = data.totals;
  const overview = [
    ["Kỳ tổng hợp", period], ["Phạm vi", scopeText || "Tất cả phòng ban được xem"],
    ["Tính", data.include === "all" ? "Mọi phiếu (cả đang chờ duyệt / bị trả lại)" : "Phiếu đã duyệt / đã báo thực hiện / hoàn tất"],
    ["Số phiếu", t.plans], ["Số dòng (mã hàng)", t.lines], ["Lượt người tăng ca", t.people],
    ["Giờ công (thực tế nếu đã báo, còn lại kế hoạch)", t.manHours], ["Giờ công kế hoạch", t.plannedManHours], ["SL thực hiện", t.actualQty],
  ];
  addTable(XLSX, wb, "Tổng quan", [["Mục", 46, (r) => r[0]], ["Giá trị", 40, (r) => r[1], true]], overview, { title: "TỔNG HỢP TĂNG CA" });
  addTable(XLSX, wb, "Theo ngày", [
    ["Ngày", 12, (d) => dmy(d.workDate)], ["Số phiếu", 10, (d) => d.plans, true], ["Số dòng", 10, (d) => d.lines, true],
    ["Lượt người", 12, (d) => d.people, true], ["Giờ công", 12, (d) => d.manHours, true], ["SL thực hiện", 14, (d) => d.actualQty, true],
  ], data.byDay);
  addTable(XLSX, wb, "Theo tổ", [
    ["Phòng ban", 26, (x) => x.departmentName || ""], ["Tổ", 22, (x) => x.teamName || ""], ["Số ngày", 10, (x) => x.days, true],
    ["Số phiếu", 10, (x) => x.plans, true], ["Lượt người", 12, (x) => x.people, true], ["Giờ công", 12, (x) => x.manHours, true],
    ["Giờ công kế hoạch", 16, (x) => x.plannedManHours, true], ["SL thực hiện", 14, (x) => x.actualQty, true],
  ], data.byTeam);
  addTable(XLSX, wb, "Theo nhân viên", [
    ["STT", 6, (e) => e.stt, true], ["MSNV", 12, (e) => e.msnv || ""], ["Họ và tên", 26, (e) => e.fullName], ["Phòng ban", 22, (e) => e.departmentName || ""],
    ["Tổ", 18, (e) => e.teamName || ""], ["Số ngày tăng ca", 14, (e) => e.days, true], ["Số ca", 9, (e) => e.shifts, true],
    ["Vắng (được chọn mà không làm)", 16, (e) => e.absent, true], ["Tổng giờ", 11, (e) => e.hours, true], ["Giờ kế hoạch", 12, (e) => e.plannedHours, true],
  ], data.byEmployee.map((e, i) => ({ ...e, stt: i + 1 })));

  const planOf = new Map(data.plans.map((p) => [p.planId, p]));
  const wByLine = new Map();
  for (const w of data.workers) {
    if (!wByLine.has(w.lineId)) wByLine.set(w.lineId, []);
    wByLine.get(w.lineId).push(w);
  }
  const detail = data.lines.map((l) => ({ ...l, p: planOf.get(l.planId), workers: wByLine.get(l.lineId) || [] })).filter((l) => l.p);
  addTable(XLSX, wb, "Chi tiết", [
    ["Số phiếu", 10, (l) => planCode(l.planId)], ["Ngày", 11, (l) => dmy(l.p.workDate)], ["Phòng ban", 20, (l) => l.p.departmentName || ""],
    ["Tổ", 16, (l) => l.p.teamName || ""], ["Trạng thái", 13, (l) => STATUS[l.p.status]?.label || l.p.status],
    ...FORM_COLUMNS.map((c) => [c.vi, c.w + 2, (l) => formCell(l, c.key), !!c.num]),
    ["Giờ KH", 8, (l) => l.plannedHours, true], ["Giờ thực tế", 10, (l) => (ACTUAL.includes(l.p.status) ? l.actualHours : ""), true],
    ["Người có mặt", 12, (l) => (ACTUAL.includes(l.p.status) ? (l.workers.length ? l.workers.filter((w) => w.attended !== false).length : l.actualPeople) : ""), true],
  ], detail);

  if (withForms) {
    const byPlan = new Map();
    for (const l of detail) {
      if (!byPlan.has(l.planId)) byPlan.set(l.planId, []);
      byPlan.get(l.planId).push(l);
    }
    for (const p of data.plans.slice(0, 200)) {
      addFormSheet(XLSX, wb, { ...p, lines: byPlan.get(p.planId) || [] }, planCode(p.planId));
    }
  }
  XLSX.writeFile(wb, safeName(`Tong hop tang ca ${dmy(data.from).replace(/\//g, "-")} den ${dmy(data.to).replace(/\//g, "-")}.xlsx`));
}
