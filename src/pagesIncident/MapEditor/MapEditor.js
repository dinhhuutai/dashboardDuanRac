// Vẽ bản đồ xưởng (người xử lý + admin) — lưới ô như Excel.
//   Công cụ: Chọn / di chuyển (kéo hình, kéo ô vuông xanh ở góc để giãn) · tô ô: Tường, Cửa, Cửa sổ, Lối đi, Cột, Cầu thang, Lối thoát hiểm
//   (kéo chuột chọn vùng như Excel rồi thả = tô cả vùng) · Tẩy · Khu vực (chuyền in, phòng — có tên, màu) · Chữ · Thiết bị
//   (chọn thiết bị ở danh sách → kéo / bấm lên bản đồ để đặt; thêm thiết bị mới ngay tại đây).
//   Phím: Ctrl+Z hoàn tác · Ctrl+Y làm lại · Delete xoá hình đang chọn · mũi tên dịch 1 ô · Esc bỏ chọn · Ctrl+S lưu.
//   Lưu kèm version: người khác vừa lưu → báo tải lại, không ghi đè mất hình.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, Eraser, Eye, Maximize2, Minus, Monitor, MousePointer2, Plus, Redo2, Save, Search, Square, Trash2, Type, Undo2,
} from "lucide-react";
import config from "~/config";
import { Button, ErrorBox, Field, Skeleton, cn, confirmDialog, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "../shared/api";
import { useSc } from "../shared/store";
import { norm } from "../shared/meta";
import { CategoryIcon, useIsDesktop } from "../shared/components";
import {
  CELL, HEAD, PAINTS, ZONE_COLORS, cellKey, cellName, clampShape, decodeCells, emptyMap, encodeCells, newId, rectOf,
} from "../shared/mapModel";
import MapCanvas from "../shared/MapCanvas";
import AssetForm from "../shared/AssetForm";
import { forgetAssets } from "../shared/AssetPicker";

const R = config.routes;
const pick = (d) => ({ cells: d.cells, shapes: d.shapes, cols: d.cols, rows: d.rows });
const TOOL_HINT = {
  select: "Bấm để chọn hình · kéo để di chuyển · kéo ô vuông xanh ở góc để giãn",
  erase: "Kéo chọn vùng để xoá màu ô (không xoá khu vực / thiết bị — chọn rồi bấm Xoá)",
  zone: "Kéo chọn vùng để tạo khu vực (chuyền in, phòng…), rồi đặt tên bên phải",
  label: "Kéo / bấm để đặt chữ, rồi sửa nội dung bên phải",
  asset: "Kéo / bấm lên bản đồ để đặt thiết bị đã chọn (bấm 1 ô = 2×2 ô)",
};

function ToolButton({ active, onClick, title, children, swatch }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={active} data-tool={title}
      className={cn("flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left text-xs font-medium transition",
        active ? "border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300")}>
      {swatch ? <span className="h-4 w-4 shrink-0 rounded-sm ring-1 ring-black/10" style={{ background: swatch }} /> : children[0]}
      <span className="truncate">{swatch ? children : children[1]}</span>
    </button>
  );
}

export default function MapEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const me = useSc((s) => s.boot?.me);
  const desktop = useIsDesktop();
  const [doc, setDocState] = useState(isNew ? emptyMap() : null);
  const [version, setVersion] = useState(null);
  const [canDelete, setCanDelete] = useState(false);
  const [error, setError] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tool, setTool] = useState("select");
  const [selectedId, setSelectedId] = useState(null);
  const [pending, setPending] = useState(null);
  const [preview, setPreview] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [assets, setAssets] = useState(null);
  const [aq, setAq] = useState("");
  const [addingAsset, setAddingAsset] = useState(false);
  const [dims, setDims] = useState({ cols: 60, rows: 40 });
  const [, setHistTick] = useState(0);
  const docRef = useRef(doc);
  const hist = useRef({ past: [], future: [] });
  const drag = useRef(null);
  const box = useRef(null);

  const setDoc = (next) => { docRef.current = next; setDocState(next); };
  /** Thay đổi có hoàn tác được */
  const commit = (next) => {
    hist.current.past.push(pick(docRef.current));
    if (hist.current.past.length > 80) hist.current.past.shift();
    hist.current.future = [];
    setDoc(next);
    setDirty(true);
    setHistTick((n) => n + 1);
  };
  const undo = () => {
    const h = hist.current;
    if (!h.past.length) return;
    h.future.push(pick(docRef.current));
    setDoc({ ...docRef.current, ...h.past.pop() });
    setDirty(true); setSelectedId(null); setHistTick((n) => n + 1);
  };
  const redo = () => {
    const h = hist.current;
    if (!h.future.length) return;
    h.past.push(pick(docRef.current));
    setDoc({ ...docRef.current, ...h.future.pop() });
    setDirty(true); setSelectedId(null); setHistTick((n) => n + 1);
  };

  // tải bản đồ + danh mục thiết bị (cả thiết bị ngừng dùng — để hiện tên trên hình đã đặt)
  useEffect(() => {
    if (isNew) { setDims({ cols: 60, rows: 40 }); return; }
    scApi.map(id).then((m) => {
      if (!m.canEdit) { setError("Chỉ người xử lý (thành viên nhóm xử lý) hoặc quản trị được sửa bản đồ"); return; }
      const d = { name: m.name, description: m.description || "", cols: m.cols, rows: m.rows, sortOrder: m.sortOrder || 0, cells: decodeCells(m.data.cells), shapes: m.data.shapes || [] };
      setDoc(d); setVersion(m.version); setCanDelete(m.canDelete); setDims({ cols: m.cols, rows: m.rows });
      hist.current = { past: [], future: [] };
    }).catch((e) => setError(errorMessage(e)));
  }, [id, isNew]);
  const loadAssets = useCallback(() => scApi.assets({ active: "all" }).then(setAssets).catch(() => setAssets([])), []);
  useEffect(() => { loadAssets(); }, [loadAssets]);
  // vừa khung lần đầu
  const fitted = useRef(false);
  useEffect(() => {
    if (!doc || fitted.current || !box.current) return;
    fitted.current = true;
    const fit = (box.current.clientWidth - 16) / (HEAD + doc.cols * CELL);
    setZoom(Math.max(0.3, Math.min(1.25, Math.round(fit * 20) / 20)));
  }, [doc]);

  // rời trang khi chưa lưu
  useEffect(() => {
    if (!dirty) return undefined;
    const onBefore = (e) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", onBefore);
    return () => window.removeEventListener("beforeunload", onBefore);
  }, [dirty]);

  const assetById = useMemo(() => Object.fromEntries((assets || []).map((a) => [a.assetId, a])), [assets]);
  const placed = useMemo(() => new Set((doc?.shapes || []).filter((s) => s.kind === "asset").map((s) => s.assetId)), [doc]);
  const runs = useMemo(() => (doc ? encodeCells(doc.cells, doc.cols, doc.rows) : []), [doc]);
  const selected = doc?.shapes.find((s) => s.id === selectedId) || null;
  const toolColor = PAINTS[tool]?.color || (tool === "erase" ? "#ef4444" : tool === "zone" ? "#2563eb" : "#0f172a");

  /* ------------------------------ chuột / chạm ------------------------------ */
  const onDown = (cell, target) => {
    const d = docRef.current;
    if (tool === "select") {
      const s = target.shapeId && d.shapes.find((x) => x.id === target.shapeId);
      if (!s) { setSelectedId(null); drag.current = null; return; }
      setSelectedId(s.id);
      drag.current = { mode: target.handle === "resize" ? "resize" : "move", start: cell, orig: { ...s }, before: pick(d), moved: false };
      return;
    }
    if (tool === "asset" && !pending) { toast.error("Chọn thiết bị ở danh sách bên cạnh trước"); return; }
    drag.current = { mode: "rect", start: cell };
    setPreview({ ...rectOf(cell, cell), color: toolColor });
  };
  const onMove = (cell) => {
    const g = drag.current;
    if (!g) return;
    if (g.mode === "rect") { setPreview({ ...rectOf(g.start, cell), color: toolColor }); return; }
    const d = docRef.current;
    const o = g.orig;
    const next = g.mode === "move"
      ? clampShape({ ...o, x: o.x + cell.x - g.start.x, y: o.y + cell.y - g.start.y }, d.cols, d.rows)
      : clampShape({ ...o, w: Math.max(1, cell.x - o.x + 1), h: Math.max(1, cell.y - o.y + 1) }, d.cols, d.rows);
    const cur = d.shapes.find((x) => x.id === o.id);
    if (!cur || (cur.x === next.x && cur.y === next.y && cur.w === next.w && cur.h === next.h)) return;
    g.moved = true;
    setDoc({ ...d, shapes: d.shapes.map((x) => (x.id === o.id ? next : x)) });
  };
  const onUp = (cell) => {
    const g = drag.current;
    drag.current = null;
    if (!g) return;
    if (g.mode !== "rect") {
      if (g.moved) {
        hist.current.past.push(g.before);
        hist.current.future = [];
        setDirty(true); setHistTick((n) => n + 1);
      }
      return;
    }
    setPreview(null);
    const r = rectOf(g.start, cell);
    const d = docRef.current;
    if (PAINTS[tool] || tool === "erase") {
      const cells = { ...d.cells };
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
        if (tool === "erase") delete cells[cellKey(x, y)]; else cells[cellKey(x, y)] = tool;
      }
      commit({ ...d, cells });
      return;
    }
    let shape = null;
    if (tool === "zone") {
      const n = d.shapes.filter((s) => s.kind === "zone").length;
      shape = { id: newId(), kind: "zone", ...r, text: `Khu ${n + 1}`, color: ZONE_COLORS[n % ZONE_COLORS.length] };
    } else if (tool === "label") {
      shape = clampShape({ id: newId(), kind: "label", x: r.x, y: r.y, w: Math.max(r.w, 4), h: r.h, text: "Chữ" }, d.cols, d.rows);
    } else if (tool === "asset" && pending) {
      const click = r.w === 1 && r.h === 1;
      shape = clampShape({ id: newId(), kind: "asset", x: r.x, y: r.y, w: click ? 2 : r.w, h: click ? 2 : r.h, assetId: pending.assetId }, d.cols, d.rows);
      setPending(null);
    }
    if (!shape) return;
    commit({ ...d, shapes: [...d.shapes, shape] });
    setSelectedId(shape.id);
    setTool("select");
  };

  /* ------------------------------ hình đang chọn ------------------------------ */
  const updateSelected = (patch, { live } = {}) => {
    const d = docRef.current;
    const next = { ...d, shapes: d.shapes.map((s) => (s.id === selectedId ? clampShape({ ...s, ...patch }, d.cols, d.rows) : s)) };
    if (live) { setDoc(next); setDirty(true); } else commit(next);
  };
  const removeSelected = () => {
    if (!selectedId) return;
    const d = docRef.current;
    commit({ ...d, shapes: d.shapes.filter((s) => s.id !== selectedId) });
    setSelectedId(null);
  };
  // gõ chữ: gộp thành 1 bước hoàn tác khi bắt đầu sửa
  const textEditStart = useRef(null);
  const onTextFocus = () => { textEditStart.current = pick(docRef.current); };
  const onTextBlur = () => {
    const before = textEditStart.current;
    textEditStart.current = null;
    if (before && before.shapes !== docRef.current.shapes) { hist.current.past.push(before); hist.current.future = []; setHistTick((n) => n + 1); }
  };

  /* ------------------------------ kích thước bản đồ ------------------------------ */
  const applyDims = async () => {
    const d = docRef.current;
    const cols = Math.max(5, Math.min(300, Number(dims.cols) || d.cols));
    const rows = Math.max(5, Math.min(300, Number(dims.rows) || d.rows));
    setDims({ cols, rows });
    if (cols === d.cols && rows === d.rows) return;
    if (cols < d.cols || rows < d.rows) {
      const cut = d.shapes.some((s) => s.x + s.w > cols || s.y + s.h > rows) || Object.keys(d.cells).some((k) => { const [x, y] = k.split(",").map(Number); return x >= cols || y >= rows; });
      if (cut && !(await confirmDialog({ title: "Thu nhỏ bản đồ", message: "Phần đã vẽ ở ngoài khung mới sẽ bị cắt / dồn vào trong. Tiếp tục?", confirmText: "Thu nhỏ", danger: true }))) {
        setDims({ cols: d.cols, rows: d.rows });
        return;
      }
    }
    const cells = {};
    for (const [k, v] of Object.entries(d.cells)) { const [x, y] = k.split(",").map(Number); if (x < cols && y < rows) cells[k] = v; }
    commit({ ...d, cols, rows, cells, shapes: d.shapes.map((s) => clampShape(s, cols, rows)) });
    if (box.current) setZoom(Math.max(0.3, Math.min(1.25, Math.round(((box.current.clientWidth - 16) / (HEAD + cols * CELL)) * 20) / 20)));
  };

  /* ------------------------------ lưu / xoá ------------------------------ */
  const save = async () => {
    const d = docRef.current;
    if (!d.name.trim()) return toast.error("Nhập tên bản đồ");
    setSaving(true);
    try {
      const r = await scApi.saveMap(isNew ? null : id, {
        name: d.name.trim(), description: d.description, cols: d.cols, rows: d.rows, sortOrder: Number(d.sortOrder) || 0,
        version, data: { cells: encodeCells(d.cells, d.cols, d.rows), shapes: d.shapes },
      });
      setVersion(r.version); setDirty(false);
      toast.success("Đã lưu bản đồ");
      if (isNew) navigate(`${R.incidentMap}/${r.mapId}/edit`, { replace: true });
    } catch (e) { toast.error(errorMessage(e)); } finally { setSaving(false); }
  };
  const saveRef = useRef(save);
  saveRef.current = save;
  const leave = async () => {
    if (dirty && !(await confirmDialog({ title: "Chưa lưu", message: "Bản đồ có thay đổi chưa lưu. Bỏ thay đổi và thoát?", confirmText: "Bỏ thay đổi", danger: true }))) return;
    setDirty(false);
    navigate(isNew ? R.incidentMap : `${R.incidentMap}/${id}`);
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: "Xoá bản đồ", message: `Xoá bản đồ "${doc.name}"? Thiết bị và sự cố không bị xoá.`, confirmText: "Xoá", danger: true }))) return;
    try { await scApi.deleteMap(id); setDirty(false); toast.success("Đã xoá bản đồ"); navigate(R.incidentMap, { replace: true }); } catch (e) { toast.error(errorMessage(e)); }
  };

  /* ------------------------------ phím tắt ------------------------------ */
  useEffect(() => {
    const onKey = (e) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "");
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); return; }
      if (typing) return;
      if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); redo(); return; }
      if (e.key === "Escape") { setSelectedId(null); setTool("select"); setPending(null); setPreview(null); drag.current = null; return; }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedId) { e.preventDefault(); removeSelected(); return; }
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (arrows[e.key] && selected) { e.preventDefault(); updateSelected({ x: selected.x + arrows[e.key][0], y: selected.y + arrows[e.key][1] }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!me?.isHandler) return <Navigate to={R.incidentMap} replace />;
  if (error) return <div className="p-4"><ErrorBox message={error} /></div>;
  if (!doc) return <div className="space-y-3 p-4"><Skeleton className="h-10 w-1/2" /><Skeleton className="h-[60vh] w-full rounded-xl" /></div>;

  const shownAssets = (assets || []).filter((a) => a.isActive && !placed.has(a.assetId)
    && norm(`${a.code} ${a.name} ${a.location || ""}`).includes(norm(aq.trim())));
  const setZ = (z) => setZoom(Math.max(0.25, Math.min(3, Math.round(z * 20) / 20)));
  const canUndo = hist.current.past.length > 0;
  const canRedo = hist.current.future.length > 0;

  const panel = (
    <div className="space-y-4 text-sm">
      <section>
        <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-slate-400">Công cụ</h3>
        <div className="grid grid-cols-2 gap-1.5">
          <ToolButton active={tool === "select"} onClick={() => setTool("select")} title="Chọn / di chuyển">{[<MousePointer2 key="i" className="h-4 w-4 shrink-0" />, "Chọn / di chuyển"]}</ToolButton>
          {Object.entries(PAINTS).map(([k, p]) => (
            <ToolButton key={k} active={tool === k} onClick={() => { setTool(k); setSelectedId(null); }} swatch={p.color} title={p.label}>{p.label}</ToolButton>
          ))}
          <ToolButton active={tool === "erase"} onClick={() => { setTool("erase"); setSelectedId(null); }} title="Tẩy">{[<Eraser key="i" className="h-4 w-4 shrink-0" />, "Tẩy ô"]}</ToolButton>
          <ToolButton active={tool === "zone"} onClick={() => { setTool("zone"); setSelectedId(null); }} title="Khu vực">{[<Square key="i" className="h-4 w-4 shrink-0" />, "Khu vực / chuyền"]}</ToolButton>
          <ToolButton active={tool === "label"} onClick={() => { setTool("label"); setSelectedId(null); }} title="Chữ">{[<Type key="i" className="h-4 w-4 shrink-0" />, "Chữ"]}</ToolButton>
          <ToolButton active={tool === "asset"} onClick={() => { setTool("asset"); setSelectedId(null); }} title="Thiết bị">{[<Monitor key="i" className="h-4 w-4 shrink-0" />, "Thiết bị"]}</ToolButton>
        </div>
        <p className="mt-1.5 text-xs text-slate-500">{PAINTS[tool] ? "Kéo chuột chọn vùng (như chọn ô Excel) rồi thả để tô" : TOOL_HINT[tool]}</p>
      </section>

      {selected && (
        <section className="rounded-lg border border-blue-200 bg-blue-50/40 p-2.5" data-selected={selected.kind}>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-blue-700">
            {selected.kind === "zone" ? "Khu vực" : selected.kind === "label" ? "Chữ" : "Thiết bị"} · ô {cellName(selected.x, selected.y)}
          </h3>
          {selected.kind === "asset" ? (() => {
            const a = assetById[selected.assetId];
            return (
              <div className="mb-2 flex items-center gap-2">
                <CategoryIcon icon={a?.categoryIcon} color={a?.categoryColor} size="h-8 w-8" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-slate-900">{a ? a.code : "Thiết bị đã xoá"}</span>
                  <span className="block truncate text-xs text-slate-500">{a?.name}</span>
                </span>
                {a && <Link to={`${R.incidentAssets}/${a.assetId}`} target="_blank" className="text-xs text-blue-700 hover:underline">Xem</Link>}
              </div>
            );
          })() : (
            <>
              <input className={cn(inputCls, "mb-2")} value={selected.text || ""} maxLength={120} placeholder={selected.kind === "zone" ? "Tên khu vực (vd: Chuyền in 1)" : "Nội dung chữ"}
                onFocus={onTextFocus} onBlur={onTextBlur} onChange={(e) => updateSelected({ text: e.target.value }, { live: true })} data-field="shape-text" />
              <div className="mb-2 flex flex-wrap gap-1">
                {(selected.kind === "label" ? ["#0f172a", ...ZONE_COLORS] : ZONE_COLORS).map((c) => (
                  <button key={c} type="button" onClick={() => updateSelected({ color: c })} aria-label={c}
                    className={cn("h-6 w-6 rounded-full ring-offset-1", (selected.color || "") === c && "ring-2 ring-slate-800")} style={{ background: c }} />
                ))}
              </div>
            </>
          )}
          <div className="mb-2 grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-500">Rộng (ô)
              <input type="number" min={1} className={inputCls} value={selected.w} onChange={(e) => updateSelected({ w: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
            <label className="text-xs text-slate-500">Cao (ô)
              <input type="number" min={1} className={inputCls} value={selected.h} onChange={(e) => updateSelected({ h: Math.max(1, Number(e.target.value) || 1) })} />
            </label>
          </div>
          <Button variant="secondary" size="sm" icon={Trash2} className="w-full text-red-600" onClick={removeSelected} data-remove-shape>
            {selected.kind === "asset" ? "Gỡ khỏi bản đồ" : "Xoá"}
          </Button>
        </section>
      )}

      <section>
        <div className="mb-1.5 flex items-center gap-2">
          <h3 className="flex-1 text-xs font-semibold uppercase tracking-wide text-slate-400">Thiết bị chưa đặt ({shownAssets.length})</h3>
          <button type="button" onClick={() => setAddingAsset(true)} className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline" data-new-asset>
            <Plus className="h-3.5 w-3.5" /> Thiết bị mới
          </button>
        </div>
        <label className="relative mb-1.5 block">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
          <input value={aq} onChange={(e) => setAq(e.target.value)} placeholder="Tìm mã, tên…" className={cn(inputCls, "pl-8")} />
        </label>
        <ul className="max-h-72 space-y-1 overflow-y-auto" data-unplaced>
          {!assets && <li className="px-2 py-2 text-xs text-slate-400">Đang tải…</li>}
          {assets && !shownAssets.length && <li className="px-2 py-2 text-xs text-slate-400">{placed.size ? "Đã đặt hết thiết bị" : "Chưa có thiết bị — bấm \"Thiết bị mới\""}</li>}
          {shownAssets.map((a) => (
            <li key={a.assetId}>
              <button type="button" onClick={() => { setPending(a); setTool("asset"); setSelectedId(null); }} data-pick-asset={a.code}
                className={cn("flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left",
                  pending?.assetId === a.assetId ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-transparent hover:bg-slate-50")}>
                <CategoryIcon icon={a.categoryIcon} color={a.categoryColor} size="h-7 w-7" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-semibold text-slate-900">{a.code}</span>
                  <span className="block truncate text-xs text-slate-500">{a.name}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {placed.size > 0 && <p className="mt-1 text-xs text-slate-400">Đã đặt {placed.size} thiết bị trên bản đồ này</p>}
      </section>

      <section className="space-y-2 border-t border-slate-200 pt-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Bản đồ</h3>
        <Field label="Tên bản đồ" required>
          <input className={inputCls} value={doc.name} maxLength={100} onChange={(e) => { setDoc({ ...docRef.current, name: e.target.value }); setDirty(true); }} placeholder="vd: Xưởng in tầng 1" data-field="map-name" />
        </Field>
        <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <label className="text-xs text-slate-500">Số cột
            <input type="number" min={5} max={300} className={inputCls} value={dims.cols} onChange={(e) => setDims({ ...dims, cols: e.target.value })} onBlur={applyDims} />
          </label>
          <label className="text-xs text-slate-500">Số dòng
            <input type="number" min={5} max={300} className={inputCls} value={dims.rows} onChange={(e) => setDims({ ...dims, rows: e.target.value })} onBlur={applyDims} />
          </label>
          <Button variant="secondary" onClick={applyDims}>Đổi</Button>
        </div>
        <label className="block text-xs text-slate-500">Thứ tự (trong danh sách bản đồ)
          <input type="number" className={inputCls} value={doc.sortOrder} onChange={(e) => { setDoc({ ...docRef.current, sortOrder: e.target.value }); setDirty(true); }} />
        </label>
        {!isNew && canDelete && <Button variant="ghost" size="sm" icon={Trash2} className="text-red-600" onClick={remove}>Xoá bản đồ</Button>}
      </section>
    </div>
  );

  return (
    <div className="flex flex-col gap-2 p-2 sm:p-3 lg:h-[calc(100dvh-3.5rem)] lg:flex-row">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
        {/* thanh công cụ trên */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={leave} aria-label="Quay lại" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200"><ArrowLeft className="h-5 w-5" /></button>
          <span className="min-w-0 flex-1 truncate font-semibold text-slate-900">{isNew ? "Bản đồ mới" : `Sửa: ${doc.name}`}</span>
          <button type="button" onClick={undo} disabled={!canUndo} title="Hoàn tác (Ctrl+Z)" className="rounded-lg p-2 text-slate-600 hover:bg-slate-200 disabled:opacity-30"><Undo2 className="h-4 w-4" /></button>
          <button type="button" onClick={redo} disabled={!canRedo} title="Làm lại (Ctrl+Y)" className="rounded-lg p-2 text-slate-600 hover:bg-slate-200 disabled:opacity-30"><Redo2 className="h-4 w-4" /></button>
          <span className="mx-1 h-5 w-px bg-slate-300" />
          <button type="button" onClick={() => setZ(zoom / 1.25)} title="Thu nhỏ" className="rounded-lg p-2 text-slate-600 hover:bg-slate-200"><Minus className="h-4 w-4" /></button>
          <span className="w-10 text-center text-xs tabular-nums text-slate-500">{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZ(zoom * 1.25)} title="Phóng to" className="rounded-lg p-2 text-slate-600 hover:bg-slate-200"><Plus className="h-4 w-4" /></button>
          <button type="button" onClick={() => setZ((box.current.clientWidth - 16) / (HEAD + doc.cols * CELL))} title="Vừa khung" className="rounded-lg p-2 text-slate-600 hover:bg-slate-200"><Maximize2 className="h-4 w-4" /></button>
          <span className="mx-1 h-5 w-px bg-slate-300" />
          {!isNew && !dirty && <Link to={`${R.incidentMap}/${id}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50"><Eye className="h-4 w-4" /> Xem</Link>}
          <Button icon={Save} loading={saving} onClick={save} className="h-9" data-save-map>
            Lưu{dirty ? " *" : ""}
          </Button>
        </div>
        {pending && (
          <p className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm text-blue-800">Đang đặt <b>{pending.code}</b> — kéo / bấm lên bản đồ. <button type="button" className="underline" onClick={() => { setPending(null); setTool("select"); }}>Huỷ</button></p>
        )}
        <div ref={box} className="h-[60vh] min-h-[320px] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2 lg:h-auto lg:min-h-0 lg:flex-1" data-editor-box>
          <MapCanvas editable cols={doc.cols} rows={doc.rows} runs={runs} shapes={doc.shapes} zoom={zoom} assets={assetById}
            selectedId={selectedId} preview={preview} onDown={onDown} onMove={onMove} onUp={onUp} />
        </div>
        {!desktop && <p className="text-xs text-slate-500">Vẽ trên máy tính sẽ dễ hơn — trên điện thoại vẫn kéo ngón tay để tô / đặt được.</p>}
      </div>
      <aside className="shrink-0 rounded-xl border border-slate-200 bg-white p-3 lg:w-[300px] lg:overflow-y-auto">{panel}</aside>

      {addingAsset && (
        <AssetForm onClose={() => setAddingAsset(false)} onSaved={async (assetId) => {
          forgetAssets();
          const list = await scApi.assets({ active: "all" }).catch(() => null);
          if (list) {
            setAssets(list);
            const a = list.find((x) => x.assetId === assetId);
            if (a) { setPending(a); setTool("asset"); toast.info(`Kéo / bấm lên bản đồ để đặt ${a.code}`); }
          }
        }} />
      )}
    </div>
  );
}
