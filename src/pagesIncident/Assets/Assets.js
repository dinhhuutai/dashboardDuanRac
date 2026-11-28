// Danh mục thiết bị — mỗi thiết bị có tem QR (quét = báo sự cố cho đúng thiết bị), số sự cố đang mở, lần báo gần nhất.
// Người xử lý / admin thêm, sửa, in tem QR hàng loạt; nhân viên chỉ xem.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Monitor, Plus, Printer, Search, X } from "lucide-react";
import config from "~/config";
import { Button, CardListSkeleton, EmptyState, ErrorBox, Refreshing, TableSkeleton, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "../shared/api";
import { useSc } from "../shared/store";
import { fmtWhen, norm } from "../shared/meta";
import { CategoryIcon, Page, useIsDesktop } from "../shared/components";
import AssetForm from "../shared/AssetForm";
import { printLabels } from "../shared/qr";

const R = config.routes;

export default function Assets() {
  const me = useSc((s) => s.boot?.me);
  const categories = useSc((s) => s.boot?.categories || []);
  const desktop = useIsDesktop();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [active, setActive] = useState("1");
  const [picked, setPicked] = useState(() => new Set());
  const [editing, setEditing] = useState(null); // null | {} (thêm) | asset
  const [printing, setPrinting] = useState(false);
  const seq = useRef(0);

  const load = useCallback(async () => {
    const my = ++seq.current;
    setLoading(true);
    try {
      const d = await scApi.assets({ active, categoryId: cat || undefined });
      if (my === seq.current) { setRows(d); setError(null); }
    } catch (e) { if (my === seq.current) setError(errorMessage(e)); } finally { if (my === seq.current) setLoading(false); }
  }, [active, cat]);
  useEffect(() => { load(); }, [load]);

  // tìm ngay trên máy (danh mục vài trăm thiết bị)
  const shown = useMemo(() => {
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    return (rows || []).filter((a) => words.every((w) => norm(`${a.code} ${a.name} ${a.location || ""} ${a.departmentName || ""}`).includes(w)));
  }, [rows, q]);
  const canEdit = !!me?.isHandler;
  const toggle = (id) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allPicked = shown.length > 0 && shown.every((a) => picked.has(a.assetId));

  const print = async () => {
    const list = shown.filter((a) => picked.size === 0 || picked.has(a.assetId));
    if (!list.length) return toast.error("Không có thiết bị để in");
    if (list.length > 200) return toast.error("Tối đa 200 tem mỗi lần — chọn bớt / lọc theo loại");
    setPrinting(true);
    try { await printLabels(list); } catch (e) { toast.error(e.message); } finally { setPrinting(false); }
  };

  return (
    <Page wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-xl font-bold text-slate-900 sm:text-2xl">Thiết bị</h1>
        {canEdit && (
          <Button variant="secondary" icon={Printer} loading={printing} onClick={print} data-print>
            <span className="hidden sm:inline">In tem QR</span>{picked.size ? ` (${picked.size})` : ""}
          </Button>
        )}
        {canEdit && <Button icon={Plus} onClick={() => setEditing({})} data-add-asset>Thêm thiết bị</Button>}
      </div>

      <div className="mb-3 grid gap-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:grid-cols-[1fr_200px_160px] sm:p-3">
        <label className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm mã, tên, vị trí, phòng ban…" className={cn(inputCls, "pl-9")} />
          {q && <button type="button" onClick={() => setQ("")} className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Xoá"><X className="h-4 w-4" /></button>}
        </label>
        <select className={inputCls} value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Loại">
          <option value="">Mọi loại</option>
          {categories.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}
        </select>
        <select className={inputCls} value={active} onChange={(e) => setActive(e.target.value)} aria-label="Tình trạng">
          <option value="1">Đang sử dụng</option>
          <option value="0">Ngừng sử dụng</option>
          <option value="all">Tất cả</option>
        </select>
      </div>

      {error && !rows ? <ErrorBox message={error} onRetry={load} /> : !rows ? (desktop ? <TableSkeleton rows={8} cols={6} /> : <CardListSkeleton rows={4} />) : (
        <Refreshing active={loading}>
          {!shown.length ? (
            <EmptyState icon={Monitor} title={rows.length ? "Không tìm thấy thiết bị" : "Chưa có thiết bị nào"}>
              {!rows.length && canEdit && "Thêm thiết bị để in tem QR dán lên máy — công nhân quét là báo được sự cố đúng máy."}
            </EmptyState>
          ) : desktop ? (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full min-w-[900px] text-sm" data-asset-table>
                <thead className="border-b border-slate-200 bg-slate-50/60 text-left text-xs font-semibold text-slate-500">
                  <tr>
                    {canEdit && (
                      <th className="w-10 px-3 py-2.5"><input type="checkbox" checked={allPicked} aria-label="Chọn tất cả"
                        onChange={() => setPicked(allPicked ? new Set() : new Set(shown.map((a) => a.assetId)))} /></th>
                    )}
                    <th className="px-3 py-2.5">Mã</th><th className="px-3 py-2.5">Tên thiết bị</th><th className="px-3 py-2.5">Vị trí</th>
                    <th className="px-3 py-2.5">Phòng ban</th><th className="px-3 py-2.5">Nhóm xử lý</th>
                    <th className="px-3 py-2.5 text-right">Sự cố chưa xong</th><th className="px-3 py-2.5 text-right">Tổng sự cố</th><th className="px-3 py-2.5">Lần báo gần nhất</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {shown.map((a) => (
                    <tr key={a.assetId} className={cn("hover:bg-slate-50", !a.isActive && "text-slate-400")}>
                      {canEdit && <td className="px-3 py-2"><input type="checkbox" checked={picked.has(a.assetId)} onChange={() => toggle(a.assetId)} aria-label={`Chọn ${a.code}`} /></td>}
                      <td className="whitespace-nowrap px-3 py-2"><Link to={`${R.incidentAssets}/${a.assetId}`} className="font-semibold text-blue-700 hover:underline">{a.code}</Link></td>
                      <td className="px-3 py-2">
                        <span className="flex items-center gap-2">
                          <CategoryIcon icon={a.categoryIcon} color={a.categoryColor} size="h-7 w-7" />
                          <span className="min-w-0"><span className="block truncate text-slate-800">{a.name}</span><span className="block truncate text-xs text-slate-400">{a.categoryName}</span></span>
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-600">{a.location}</td>
                      <td className="px-3 py-2 text-slate-600">{a.departmentName}</td>
                      <td className="px-3 py-2 text-slate-600">{a.teamName}</td>
                      <td className={cn("px-3 py-2 text-right tabular-nums", a.openCount ? "font-semibold text-red-600" : "text-slate-400")}>{a.openCount}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-600">{a.totalCount}</td>
                      <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-500">{fmtWhen(a.lastReportedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-2">
              {shown.map((a) => (
                <Link key={a.assetId} to={`${R.incidentAssets}/${a.assetId}`} className={cn("flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 active:bg-slate-50", !a.isActive && "opacity-60")}>
                  <CategoryIcon icon={a.categoryIcon} color={a.categoryColor} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">{a.name}</span>
                    <span className="block truncate text-xs text-slate-500">{[a.code, a.location].filter(Boolean).join(" · ")}</span>
                  </span>
                  {a.openCount > 0 && <span className="shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-600">{a.openCount} chưa xong</span>}
                </Link>
              ))}
            </div>
          )}
          <p className="mt-2 text-right text-xs text-slate-400">{shown.length} thiết bị</p>
        </Refreshing>
      )}

      {editing && <AssetForm asset={editing.assetId ? editing : null} onClose={() => setEditing(null)} onSaved={() => load()} />}
    </Page>
  );
}
