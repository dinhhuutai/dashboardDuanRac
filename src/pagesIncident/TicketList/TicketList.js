// Danh sách sự cố — "cái nào chưa xong, cái nào xong rồi".
//   Người xử lý: số liệu đầu trang (bấm = lọc) · phạm vi Nhóm của tôi / Tất cả / Việc của tôi / Tôi báo · lọc trạng thái, loại, nhóm,
//   ưu tiên, ngày báo · tìm (mã, mô tả, người báo, thiết bị…) · xuất Excel.
//   Nhân viên: sự cố mình báo + nhắc xác nhận sự cố đã xử lý xong.
// Bộ lọc nằm trên URL (?view=&status=&q=&categoryId=&teamId=&priority=&from=&to=&page=) → quay lại / chia sẻ đường dẫn giữ nguyên.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardList, Download, Filter, Inbox, Plus, Search, Timer, X } from "lucide-react";
import config from "~/config";
import { Button, CardListSkeleton, EmptyState, ErrorBox, Refreshing, TableSkeleton, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "../shared/api";
import { useSc } from "../shared/store";
import { PRIORITY, PRIORITY_ORDER, nowVn } from "../shared/meta";
import { KpiTile, Page, Pills, TicketList as TicketRows, useIsDesktop } from "../shared/components";
import { exportTickets } from "../shared/exportExcel";

const R = config.routes;
const SIZE = 30;
const FILTER_KEYS = ["categoryId", "teamId", "priority", "from", "to"];

export default function TicketList() {
  const [params, setParams] = useSearchParams();
  const me = useSc((s) => s.boot?.me);
  const categories = useSc((s) => s.boot?.categories || []);
  const teams = useSc((s) => s.boot?.teams || []);
  const counts = useSc((s) => s.counts);
  const desktop = useIsDesktop();
  const handler = !!me?.isHandler;

  // như backend tickets.js: admin mặc định xem tất cả; người xử lý xem nhóm mình (+ sự cố chưa có nhóm)
  const defaultView = handler ? (!me.isAdmin && me.teamIds.length ? "team" : "all") : "reported";
  const view = handler ? params.get("view") || defaultView : "reported";
  const status = params.get("status") || "open";
  const q = params.get("q") || "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filterQs = FILTER_KEYS.map((k) => params.get(k) || "").join("|");

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [showFilters, setShowFilters] = useState(() => FILTER_KEYS.some((k) => params.get(k)));
  const [qInput, setQInput] = useState(q);
  const seq = useRef(0);

  const query = useMemo(() => {
    const o = { view, status, page, size: SIZE };
    if (q) o.q = q;
    for (const k of FILTER_KEYS) if (params.get(k)) o[k] = params.get(k);
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, status, page, q, filterQs]);

  const load = useCallback(async (quiet) => {
    const my = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const d = await scApi.tickets(query, quiet ? { silent: true } : undefined);
      if (my === seq.current) { setData(d); setError(null); }
    } catch (e) {
      if (my === seq.current) setError(errorMessage(e));
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [query]);
  useEffect(() => { load(); }, [load]);
  // có thông báo mới / quay lại tab → tải lại nhẹ
  useEffect(() => { if (data) load(true); }, [counts.lastNotificationId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === "visible") load(true); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);
  useEffect(() => { setQInput(q); }, [q]);

  const setParam = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === null || v === "") next.delete(k); else next.set(k, String(v));
    }
    if (!("page" in patch)) next.delete("page");
    setParams(next, { replace: true });
  };
  // ô tìm: chờ 400 ms sau khi ngừng gõ
  useEffect(() => {
    if (qInput === q) return undefined;
    const t = setTimeout(() => setParam({ q: qInput.trim() }), 400);
    return () => clearTimeout(t);
  }, [qInput]); // eslint-disable-line react-hooks/exhaustive-deps

  const s = data?.summary || {};
  const now = nowVn();
  const doExport = async () => {
    setExporting(true);
    try {
      const all = await scApi.tickets({ ...query, page: 1, size: 2000 });
      if (!all.rows.length) return toast.info("Không có sự cố nào để xuất");
      await exportTickets(all.rows, "Danh sach su co");
      if (all.total > all.rows.length) toast.info(`Đã xuất ${all.rows.length}/${all.total} sự cố — thu hẹp bộ lọc ngày để xuất hết`);
    } catch (e) { toast.error(errorMessage(e)); } finally { setExporting(false); }
  };

  const statusPills = handler
    ? [["open", "Chưa xong", s.open], ["new", "Chưa nhận", s.new, "red"], ["doing", "Đang xử lý", s.doing], ["overdue", "Quá hạn", s.overdue, "red"],
      ["resolved", "Chờ xác nhận", s.resolved], ["closed", "Hoàn tất", s.closed], ["cancelled", "Đã huỷ", s.cancelled], ["all", "Tất cả", s.total]]
    : [["open", "Đang xử lý", s.open], ["resolved", "Chờ tôi xác nhận", s.resolved, "red"], ["closed", "Đã xong", s.closed], ["all", "Tất cả", s.total]];
  const viewPills = [["all", "Tất cả sự cố"], ["team", "Nhóm của tôi"], ["mine", "Việc của tôi"], ["reported", "Tôi báo / ghi"]]
    .filter(([k]) => k !== "team" || me?.teamIds?.length);
  const activeFilters = FILTER_KEYS.filter((k) => params.get(k)).length;
  const rows = data?.rows || [];
  const total = data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / SIZE));

  return (
    <Page wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-xl font-bold text-slate-900 sm:text-2xl">
          {!handler ? "Sự cố tôi báo" : view === "mine" ? "Việc của tôi" : view === "reported" ? "Sự cố tôi báo / ghi hộ" : "Sự cố"}
        </h1>
        {handler && <Button variant="secondary" icon={Download} loading={exporting} onClick={doExport} className="hidden sm:inline-flex">Xuất Excel</Button>}
        <Link to={R.incidentNew} className="hidden h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 lg:inline-flex">
          <Plus className="h-4 w-4" /> {handler ? "Ghi / báo sự cố" : "Báo sự cố"}
        </Link>
      </div>

      {/* nhắc người báo xác nhận */}
      {!handler && counts.toConfirm > 0 && status !== "resolved" && (
        <button type="button" onClick={() => setParam({ status: "resolved" })} data-confirm-banner
          className="mb-3 flex w-full items-center gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-left text-sm text-violet-900">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span className="flex-1"><b>{counts.toConfirm} sự cố</b> đã được xử lý xong — bấm để kiểm tra và xác nhận</span>
          <ChevronRight className="h-4 w-4" />
        </button>
      )}

      {handler && (
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <KpiTile label="Chưa xong" value={s.open ?? "–"} tone="blue" icon={ClipboardList} active={status === "open"} onClick={() => setParam({ status: "open" })} />
          <KpiTile label="Chưa ai nhận" value={s.new ?? "–"} tone={s.new ? "red" : "slate"} icon={Inbox} active={status === "new"} onClick={() => setParam({ status: "new" })} />
          <KpiTile label="Quá hạn" value={s.overdue ?? "–"} tone={s.overdue ? "red" : "slate"} icon={AlertTriangle} active={status === "overdue"} onClick={() => setParam({ status: "overdue" })} />
          <KpiTile label="Hoàn tất hôm nay" value={s.closedToday ?? "–"} tone="green" icon={Timer} active={false} onClick={() => setParam({ status: "closed" })} />
        </div>
      )}

      <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
        {handler && <Pills value={view} onChange={(v) => setParam({ view: v === defaultView ? "" : v })} items={viewPills} />}
        <Pills value={status} onChange={(v) => setParam({ status: v === "open" ? "" : v })} items={statusPills} />
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Tìm mã (SC-12), mô tả, người báo, thiết bị…" className={cn(inputCls, "pl-9")} data-search />
            {qInput && <button type="button" onClick={() => setQInput("")} className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Xoá"><X className="h-4 w-4" /></button>}
          </label>
          <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}
            className={cn("relative inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium",
              showFilters || activeFilters ? "border-blue-300 bg-blue-50 text-blue-700" : "border-slate-300 text-slate-600 hover:bg-slate-50")}>
            <Filter className="h-4 w-4" /><span className="hidden sm:inline">Lọc</span>
            {activeFilters > 0 && <span className="rounded-full bg-blue-700 px-1.5 text-[11px] leading-[18px] text-white">{activeFilters}</span>}
          </button>
        </div>
        {showFilters && (
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-6" data-filters>
            <select className={inputCls} value={params.get("categoryId") || ""} onChange={(e) => setParam({ categoryId: e.target.value })} aria-label="Loại sự cố">
              <option value="">Mọi loại sự cố</option>
              {categories.map((c) => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}
            </select>
            {handler && (
              <select className={inputCls} value={params.get("teamId") || ""} onChange={(e) => setParam({ teamId: e.target.value })} aria-label="Nhóm xử lý">
                <option value="">Mọi nhóm xử lý</option>
                {teams.filter((t) => t.isActive).map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
                <option value="none">Chưa có nhóm</option>
              </select>
            )}
            <select className={inputCls} value={params.get("priority") || ""} onChange={(e) => setParam({ priority: e.target.value })} aria-label="Ưu tiên">
              <option value="">Mọi mức ưu tiên</option>
              {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">Từ
              <input type="date" className={inputCls} value={params.get("from") || ""} onChange={(e) => setParam({ from: e.target.value })} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">Đến
              <input type="date" className={inputCls} value={params.get("to") || ""} onChange={(e) => setParam({ to: e.target.value })} />
            </label>
            {activeFilters > 0 && (
              <Button variant="ghost" onClick={() => setParam(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])))}>Bỏ lọc</Button>
            )}
          </div>
        )}
      </div>

      {error && !data ? (
        <ErrorBox message={error} onRetry={() => load()} />
      ) : !data ? (
        desktop ? <TableSkeleton rows={8} cols={7} /> : <CardListSkeleton rows={5} />
      ) : (
        <Refreshing active={loading}>
          {rows.length === 0 ? (
            <EmptyState icon={status === "open" || status === "new" || status === "overdue" ? CheckCircle2 : Inbox}
              title={status === "open" ? "Không có sự cố nào chưa xong" : status === "new" ? "Không có sự cố chờ nhận" : status === "overdue" ? "Không có sự cố quá hạn" : "Không có sự cố nào"}>
              {!handler && status === "open" && (
                <Link to={R.incidentNew} className="mt-3 inline-flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white">
                  <Plus className="h-4 w-4" /> Báo sự cố
                </Link>
              )}
            </EmptyState>
          ) : (
            <TicketRows rows={rows} now={now} />
          )}
          {total > SIZE && (
            <div className="mt-3 flex items-center justify-end gap-2 text-sm text-slate-600">
              <span className="tabular-nums">{(page - 1) * SIZE + 1}–{Math.min(total, page * SIZE)} / {total}</span>
              <button type="button" disabled={page <= 1} onClick={() => setParam({ page: page - 1 })} className="rounded-lg border border-slate-300 bg-white p-2 disabled:opacity-40" aria-label="Trang trước"><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" disabled={page >= pages} onClick={() => setParam({ page: page + 1 })} className="rounded-lg border border-slate-300 bg-white p-2 disabled:opacity-40" aria-label="Trang sau"><ChevronRight className="h-4 w-4" /></button>
            </div>
          )}
        </Refreshing>
      )}
    </Page>
  );
}
