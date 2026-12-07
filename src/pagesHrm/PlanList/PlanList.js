// Danh sách phiếu tăng ca. Hộp (menu trái): Phiếu tăng ca (mọi phiếu được xem) · Cần tôi duyệt · Chờ tôi xác nhận · Cần báo thực hiện
// · Phiếu tôi lập. Lọc trạng thái, ngày tăng ca, phòng, tổ; tìm mã phiếu (TC-12), mã hàng, khách hàng, người lập, tên nhân viên.
// Bộ lọc nằm trên URL (?box=&status=&q=&from=&to=&departmentId=&teamId=&page=).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, ChevronsRight, Filter, Inbox, Plus, Search, X } from "lucide-react";
import config from "~/config";
import { Button, CardListSkeleton, EmptyState, ErrorBox, Refreshing, TableSkeleton, cn, inputCls } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { useHr } from "../shared/store";
import { STATUS, STATUS_ORDER } from "../shared/meta";
import { Page, Pills, PlanCard, PlanTable, useIsDesktop } from "../shared/components";

const R = config.routes;
const SIZE = 30;
const FILTER_KEYS = ["from", "to", "departmentId", "teamId"];
const TITLES = {
  all: "Phiếu tăng ca",
  approve: "Phiếu cần tôi duyệt",
  confirm: "Chờ tôi xác nhận kết quả",
  report: "Cần báo thực hiện",
  mine: "Phiếu tôi lập",
  worker: "Phiếu có tôi tăng ca",
};
const HINT = {
  approve: "Phiếu đang tới lượt bạn duyệt.",
  confirm: "Tổ đã báo giờ thực tế, SL thực hiện — kiểm tra rồi xác nhận.",
  report: "Phiếu đã duyệt, đã tới ngày tăng ca — nhập giờ thật, SL thực hiện, ai có mặt.",
};

export default function PlanList() {
  const [params, setParams] = useSearchParams();
  const departments = useHr((s) => s.boot?.departments || []);
  const teams = useHr((s) => s.boot?.teams || []);
  const counts = useHr((s) => s.counts);
  const desktop = useIsDesktop();

  const box = TITLES[params.get("box")] ? params.get("box") : "all";
  const status = params.get("status") || "all";
  const q = params.get("q") || "";
  const page = Math.max(1, Number(params.get("page")) || 1);
  const filterQs = FILTER_KEYS.map((k) => params.get(k) || "").join("|");

  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showFilters, setShowFilters] = useState(() => FILTER_KEYS.some((k) => params.get(k)));
  const [qInput, setQInput] = useState(q);
  const seq = useRef(0);

  const query = useMemo(() => {
    const o = { box, status, page, size: SIZE };
    if (q) o.q = q;
    for (const k of FILTER_KEYS) if (params.get(k)) o[k] = params.get(k);
    return o;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [box, status, page, q, filterQs]);

  const load = useCallback(async (quiet) => {
    const my = ++seq.current;
    if (!quiet) setLoading(true);
    try {
      const d = await hrApi.plans(query, quiet ? { silent: true } : undefined);
      if (my === seq.current) { setData(d); setError(null); }
    } catch (e) {
      if (my === seq.current) setError(errorMessage(e));
    } finally {
      if (my === seq.current) setLoading(false);
    }
  }, [query]);
  useEffect(() => { load(); }, [load]);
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
    setParams(next, { replace: !("page" in patch) });
  };
  useEffect(() => {
    if (qInput === q) return undefined;
    const t = setTimeout(() => setParam({ q: qInput.trim() }), 400);
    return () => clearTimeout(t);
  }, [qInput]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  const s = data?.summary || {};
  const totalAll = STATUS_ORDER.reduce((n, k) => n + (s[k] || 0), 0);
  const statusPills = [["all", "Tất cả", totalAll], ...STATUS_ORDER.map((k) => [k, STATUS[k].label, s[k], k === "returned" ? "red" : undefined])]
    .filter(([k, , n]) => k === "all" || k === status || n);
  const deptId = Number(params.get("departmentId")) || null;
  const teamOptions = deptId ? teams.filter((t) => t.departmentId === deptId) : teams;
  const activeFilters = FILTER_KEYS.filter((k) => params.get(k)).length;
  const rows = data?.rows || [];
  const total = data?.total || 0;
  const pages = Math.max(1, Math.ceil(total / SIZE));

  return (
    <Page wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-xl font-bold text-slate-900 sm:text-2xl">{TITLES[box]}</h1>
        <Link to={R.hrOtNew} className="hidden h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 lg:inline-flex">
          <Plus className="h-4 w-4" /> Lập phiếu tăng ca
        </Link>
      </div>
      {HINT[box] && <p className="-mt-2 mb-3 text-sm text-slate-500">{HINT[box]}</p>}

      {/* nhắc việc cần làm (ở hộp "Phiếu tăng ca") */}
      {box === "all" && (
        <div className="mb-3 space-y-2" data-reminders>
          {[
            ["approve", counts.toApprove, "phiếu đang chờ bạn duyệt", "border-amber-200 bg-amber-50 text-amber-900"],
            ["confirm", counts.toConfirm, "phiếu đã báo thực hiện, chờ bạn xác nhận", "border-violet-200 bg-violet-50 text-violet-900"],
            ["report", counts.toReport, "phiếu đã tới ngày tăng ca — cần báo thực hiện", "border-blue-200 bg-blue-50 text-blue-900"],
            ["mine", counts.returned, "phiếu bị trả lại — cần sửa và gửi lại", "border-orange-200 bg-orange-50 text-orange-900"],
          ].filter(([, n]) => n > 0).map(([b, n, text, cls]) => (
            <button key={b} type="button" onClick={() => setParam({ box: b, status: b === "mine" ? "returned" : "" })}
              className={cn("flex w-full items-center gap-3 rounded-xl border px-4 py-2.5 text-left text-sm", cls)}>
              <span className="flex-1"><b>{n}</b> {text}</span>
              <ChevronsRight className="h-4 w-4" />
            </button>
          ))}
        </div>
      )}

      <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
        <Pills value={status} onChange={(v) => setParam({ status: v === "all" ? "" : v })} items={statusPills} />
        <div className="flex gap-2">
          <label className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={qInput} onChange={(e) => setQInput(e.target.value)} placeholder="Tìm mã phiếu (TC-12), mã hàng, khách hàng, người lập, nhân viên…" className={cn(inputCls, "pl-9")} data-search />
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
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-5" data-filters>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">Từ
              <input type="date" className={inputCls} value={params.get("from") || ""} onChange={(e) => setParam({ from: e.target.value })} />
            </label>
            <label className="flex items-center gap-1.5 text-xs text-slate-500">Đến
              <input type="date" className={inputCls} value={params.get("to") || ""} onChange={(e) => setParam({ to: e.target.value })} />
            </label>
            <select className={inputCls} value={params.get("departmentId") || ""} onChange={(e) => setParam({ departmentId: e.target.value, teamId: "" })} aria-label="Phòng ban">
              <option value="">Mọi phòng ban</option>
              {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
            </select>
            <select className={inputCls} value={params.get("teamId") || ""} onChange={(e) => setParam({ teamId: e.target.value })} aria-label="Tổ">
              <option value="">Mọi tổ</option>
              {teamOptions.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
            </select>
            {activeFilters > 0 && <Button variant="ghost" onClick={() => setParam(Object.fromEntries(FILTER_KEYS.map((k) => [k, ""])))}>Bỏ lọc</Button>}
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
            <EmptyState icon={Inbox} title={box === "approve" ? "Không có phiếu nào chờ bạn duyệt" : box === "confirm" ? "Không có phiếu chờ xác nhận"
              : box === "report" ? "Không có phiếu cần báo thực hiện" : "Chưa có phiếu tăng ca nào"}>
              {(box === "all" || box === "mine") && (
                <Link to={R.hrOtNew} className="mt-3 inline-flex h-11 items-center gap-2 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white">
                  <Plus className="h-4 w-4" /> Lập phiếu tăng ca
                </Link>
              )}
            </EmptyState>
          ) : desktop ? (
            <PlanTable rows={rows} />
          ) : (
            <div className="space-y-2">{rows.map((p) => <PlanCard key={p.planId} p={p} />)}</div>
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
