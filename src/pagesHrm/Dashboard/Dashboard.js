// Trang quản trị module 20 — TỔNG QUAN TĂNG CA (CHỈ admin module 20: App.js chặn route, API /api/hr/admin/dashboard chặn bằng moduleAdmin).
// Toàn công ty (lọc phòng tuỳ chọn), kỳ trên URL (?from&to&departmentId):
//   ô số: phiếu trong kỳ · giờ công · lượt người · đang chờ duyệt · chưa báo thực hiện · chờ xác nhận
//   giờ công theo ngày (cột, 1 màu) · theo phòng ban · ai đang giữ phiếu chờ duyệt · phiếu cần nhắc · top nhân viên · trạng thái phiếu
// Giờ công tính như trang Tổng hợp: phiếu đã báo thực hiện → số thực tế, mới duyệt → số kế hoạch; không tính phiếu chưa duyệt / từ chối / huỷ.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AlertTriangle, BarChart3, CheckCheck, ClipboardCheck, Clock, ListChecks, Table2, Timer, Users } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import config from "~/config";
import { ErrorBox, Refreshing, Skeleton, cn, inputCls } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { useHr } from "../shared/store";
import { STATUS_ORDER, addDays, fmtDay, fmtNum, todayYmd } from "../shared/meta";
import { Avatar, Page, Pills, StatusChip } from "../shared/components";

const R = config.routes;
const BAR = "#2a78d6"; // 1 chuỗi số liệu — cùng màu đã kiểm của module 3 (Charts.js)
const monthStart = (ymd) => `${ymd.slice(0, 7)}-01`;
const monthEnd = (ymd) => addDays(monthStart(addDays(monthStart(ymd), 32)), -1);
function presets() {
  const t = todayYmd();
  const d = new Date(`${t}T00:00:00`);
  const mon = addDays(t, -((d.getDay() + 6) % 7));
  const lastMonth = addDays(monthStart(t), -1);
  return [
    ["week", "Tuần này", mon, addDays(mon, 6)],
    ["month", "Tháng này", monthStart(t), monthEnd(t)],
    ["lastMonth", "Tháng trước", monthStart(lastMonth), lastMonth],
    ["30d", "30 ngày qua", addDays(t, -29), t],
  ];
}
const dm = (ymd) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}`;
/** Số giờ chờ → "45 phút" / "5 giờ" / "2 ngày" */
function fmtWait(h) {
  if (h === null || h === undefined) return "—";
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} phút`;
  if (h < 48) return `${Math.round(h)} giờ`;
  return `${Math.round(h / 24)} ngày`;
}

/** Ô số liệu (không bấm) */
function Tile({ label, value, sub, icon: Icon, alert }) {
  const hot = alert && Number(value) > 0;
  return (
    <div className={cn("min-w-0 rounded-xl border bg-white px-3 py-3 sm:px-4", hot ? "border-red-200" : "border-slate-200")} data-kpi={label}>
      <p className="flex items-center gap-1.5 truncate text-xs font-medium text-slate-500 sm:text-sm">
        {hot ? <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" /> : Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-slate-400" />}{label}
      </p>
      <p className={cn("mt-1 text-2xl font-bold tabular-nums leading-none", hot ? "text-red-600" : "text-slate-900")}>{fmtNum(value)}</p>
      {sub && <p className="mt-1 truncate text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}

const Empty = ({ children }) => <p className="rounded-lg bg-slate-50 py-6 text-center text-sm text-slate-400">{children}</p>;

function Card({ title, sub, action, children, className, ...rest }) {
  return (
    <section className={cn("min-w-0 rounded-xl border border-slate-200 bg-white", className)} {...rest}>
      <div className="flex items-start gap-2 border-b border-slate-100 px-3 py-2.5 sm:px-4">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-slate-800">{title}</h2>
          {sub && <p className="text-xs text-slate-500">{sub}</p>}
        </div>
        {action}
      </div>
      <div className="p-3 sm:p-4">{children}</div>
    </section>
  );
}

function DayTip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-0.5 font-semibold text-slate-700">{d.title}</p>
      <p className="text-slate-600">Giờ công: <b className="text-slate-900">{fmtNum(d.manHours)}</b></p>
      <p className="text-slate-600">Lượt người: <b className="text-slate-900">{fmtNum(d.people)}</b> · Phiếu: <b className="text-slate-900">{d.plans}</b></p>
    </div>
  );
}

/** Giờ công theo ngày (≤ 62 ngày) hoặc theo tháng — đủ mọi ngày / tháng trong kỳ (ngày không có = 0) */
function useSeries(data) {
  return useMemo(() => {
    if (!data) return { rows: [], unit: "ngày" };
    const by = new Map(data.byDay.map((d) => [d.workDate, d]));
    const days = [];
    for (let d = data.from; d <= data.to && days.length < 400; d = addDays(d, 1)) days.push(d);
    if (days.length <= 62) {
      return {
        unit: "ngày",
        rows: days.map((d) => ({ key: d, label: dm(d), title: fmtDay(d), manHours: by.get(d)?.manHours || 0, people: by.get(d)?.people || 0, plans: by.get(d)?.plans || 0 })),
      };
    }
    const months = new Map();
    for (const d of days) {
      const k = d.slice(0, 7);
      if (!months.has(k)) months.set(k, { key: k, label: `${k.slice(5, 7)}/${k.slice(2, 4)}`, title: `Tháng ${k.slice(5, 7)}/${k.slice(0, 4)}`, manHours: 0, people: 0, plans: 0 });
      const m = months.get(k);
      const x = by.get(d);
      if (x) { m.manHours += x.manHours; m.people += x.people; m.plans += x.plans; }
    }
    return { unit: "tháng", rows: [...months.values()].map((m) => ({ ...m, manHours: Math.round(m.manHours * 100) / 100 })) };
  }, [data]);
}

function DayChart({ data }) {
  const { rows, unit } = useSeries(data);
  const [table, setTable] = useState(false);
  const empty = !rows.some((r) => r.manHours);
  return (
    <Card title={`Giờ công theo ${unit}`} sub="Phiếu đã duyệt trở đi"
      action={!empty && (
        <button type="button" onClick={() => setTable((v) => !v)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50" data-chart-table>
          {table ? <><BarChart3 className="h-3.5 w-3.5" /> Biểu đồ</> : <><Table2 className="h-3.5 w-3.5" /> Bảng số</>}
        </button>
      )}>
      {empty ? (
        <p className="grid h-[220px] place-items-center rounded-lg bg-slate-50 text-sm text-slate-400">Chưa có giờ công trong kỳ</p>
      ) : table ? (
        <div className="max-h-[260px] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white text-xs text-slate-500"><tr><th className="py-1 text-left font-semibold">{unit === "ngày" ? "Ngày" : "Tháng"}</th><th className="py-1 text-right font-semibold">Phiếu</th><th className="py-1 text-right font-semibold">Lượt người</th><th className="py-1 text-right font-semibold">Giờ công</th></tr></thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {rows.filter((r) => r.plans).map((r) => <tr key={r.key}><td className="py-1">{r.title}</td><td className="py-1 text-right">{r.plans}</td><td className="py-1 text-right">{fmtNum(r.people)}</td><td className="py-1 text-right font-semibold">{fmtNum(r.manHours)}</td></tr>)}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-[220px]" role="img" aria-label={`Giờ công theo ${unit}: ${rows.filter((r) => r.manHours).map((r) => `${r.label} ${r.manHours}`).join("; ")}`} data-day-chart>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 6, right: 4, bottom: 0, left: -14 }} barCategoryGap={rows.length > 20 ? 2 : "20%"}>
              <CartesianGrid stroke="#e1e0d9" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#898781" }} tickLine={false} axisLine={{ stroke: "#c3c2b7" }} interval="preserveStartEnd" minTickGap={12} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#898781" }} tickLine={false} axisLine={false} width={44} />
              <Tooltip content={<DayTip />} cursor={{ fill: "rgba(42,120,214,0.08)" }} />
              <Bar dataKey="manHours" fill={BAR} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

/** Thanh ngang 1 màu + số in cạnh (theo phòng ban) */
function DeptBars({ rows }) {
  const max = Math.max(1, ...rows.map((x) => x.manHours));
  if (!rows.length) return <p className="py-6 text-center text-sm text-slate-400">Chưa có giờ công trong kỳ</p>;
  return (
    <ul className="space-y-2.5" data-dept-bars>
      {rows.map((x) => (
        <li key={x.departmentId} title={`${x.departmentName}: ${fmtNum(x.manHours)} giờ công · ${fmtNum(x.people)} lượt người · ${x.plans} phiếu`}>
          <div className="mb-0.5 flex items-baseline gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-slate-700">{x.departmentName}</span>
            <span className="tabular-nums font-semibold text-slate-900">{fmtNum(x.manHours)}</span>
            <span className="w-20 text-right text-xs tabular-nums text-slate-500">{x.plans} phiếu</span>
          </div>
          <div className="h-2.5 rounded-r bg-slate-100"><div className="h-2.5 rounded-r" style={{ width: `${x.manHours ? Math.max(1.5, (x.manHours / max) * 100) : 0}%`, background: BAR }} /></div>
        </li>
      ))}
    </ul>
  );
}

const planLink = (id) => `${R.hrOtView}/${id}`;

export default function Dashboard() {
  const boot = useHr((s) => s.boot);
  const [params, setParams] = useSearchParams();
  const P0 = presets();
  const from = params.get("from") || P0[1][2];
  const to = params.get("to") || P0[1][3];
  const departmentId = params.get("departmentId") || "";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const seq = useRef(0);

  const set = (patch) => {
    const n = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
    setParams(n, { replace: true });
  };
  const load = () => {
    const my = ++seq.current;
    setLoading(true);
    hrApi.dashboard({ from, to, departmentId: departmentId || undefined })
      .then((d) => { if (my === seq.current) { setData(d); setError(null); } })
      .catch((e) => { if (my === seq.current) setError(errorMessage(e)); })
      .finally(() => { if (my === seq.current) setLoading(false); });
  };
  useEffect(load, [from, to, departmentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const preset = P0.find(([, , a, b]) => a === from && b === to)?.[0];
  const reportLink = `${R.hrReport}?${new URLSearchParams({ from, to, ...(departmentId ? { departmentId } : {}) })}`;

  return (
    <Page wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Tổng quan tăng ca</h1>
          <p className="text-sm text-slate-500">Toàn công ty · chỉ admin module Nhân sự xem được trang này</p>
        </div>
        <Link to={reportLink} className="text-sm font-medium text-blue-700 hover:underline">Tổng hợp chi tiết / xuất Excel →</Link>
      </div>

      {/* bộ lọc — 1 hàng */}
      <div className="mb-3 flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 lg:flex-row lg:items-end">
        <div className="min-w-0 lg:flex-1">
          <Pills value={preset || "custom"} onChange={(k) => { const p = P0.find((x) => x[0] === k); if (p) set({ from: p[2], to: p[3] }); }}
            items={[...P0.map(([k, label]) => [k, label]), ...(preset ? [] : [["custom", "Tuỳ chọn"]])]} />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:w-[560px]">
          <label className="text-xs text-slate-500">Từ ngày<input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value })} className={cn(inputCls, "mt-0.5")} data-f="from" /></label>
          <label className="text-xs text-slate-500">Đến ngày<input type="date" value={to} onChange={(e) => e.target.value && set({ to: e.target.value })} className={cn(inputCls, "mt-0.5")} data-f="to" /></label>
          <label className="col-span-2 text-xs text-slate-500 sm:col-span-1">Phòng ban
            <select value={departmentId} onChange={(e) => set({ departmentId: e.target.value })} className={cn(inputCls, "mt-0.5")} data-f="departmentId">
              <option value="">Tất cả</option>
              {(boot?.departments || []).map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
            </select>
          </label>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-6">{[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      )}
      {data && (
        <Refreshing active={loading}>
          <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6" data-kpis>
            <Tile label="Phiếu trong kỳ" value={data.totals.all} sub={`${data.totals.plans} phiếu đã duyệt`} icon={ListChecks} />
            <Tile label="Giờ công" value={data.totals.manHours} sub={`Kế hoạch ${fmtNum(data.totals.plannedManHours)}`} icon={Clock} />
            <Tile label="Lượt người" value={data.totals.people} sub="tăng ca trong kỳ" icon={Users} />
            <Tile label="Đang chờ duyệt" value={data.pending.plans} sub="mọi ngày, chưa xong" icon={ClipboardCheck} />
            <Tile label="Chưa báo kết quả" value={data.notReported.length} sub="đã qua ngày tăng ca" icon={Timer} alert />
            <Tile label="Chờ xác nhận" value={data.notConfirmed.length} sub="đã báo, chờ quản lý" icon={CheckCheck} />
          </div>
          {data.truncated && <p className="mb-2 text-sm text-amber-700">Quá nhiều phiếu — chỉ tính 5.000 phiếu đầu. Thu hẹp khoảng ngày.</p>}

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="lg:col-span-2"><DayChart data={data} /></div>
            <Card title="Giờ công theo phòng ban" sub="Cao nhất lên trước"><DeptBars rows={data.byDepartment} /></Card>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            <Card title="Ai đang giữ phiếu chờ duyệt" sub="Tính từ lúc tới lượt người đó" data-holders>
              {!data.pending.byApprover.length ? <Empty>Không có phiếu nào đang chờ duyệt</Empty> : (
                <ul className="divide-y divide-slate-100">
                  {data.pending.byApprover.map((h) => (
                    <li key={h.userId} className="flex items-center gap-3 py-2" data-holder={h.fullName}>
                      <Avatar name={h.fullName} size={30} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-800">{h.fullName}</span>
                        <span className="block truncate text-xs text-slate-500">{h.steps.join(", ")}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm font-semibold tabular-nums text-slate-900">{h.plans} phiếu</span>
                        <span className={cn("block text-xs tabular-nums", h.maxWaitHours >= 24 ? "font-medium text-red-600" : "text-slate-500")}>lâu nhất {fmtWait(h.maxWaitHours)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {data.pending.list.length > 0 && (
                <details className="mt-2 text-sm">
                  <summary className="cursor-pointer text-blue-700">Xem {data.pending.list.length} phiếu chờ lâu nhất</summary>
                  <ul className="mt-1 divide-y divide-slate-100">
                    {data.pending.list.map((p) => (
                      <li key={`${p.planId}-${p.userId}`}>
                        <Link to={planLink(p.planId)} className="flex items-center gap-2 py-1.5 hover:bg-slate-50">
                          <span className="w-16 shrink-0 tabular-nums text-slate-500">{p.code}</span>
                          <span className="min-w-0 flex-1 truncate">{fmtDay(p.workDate)} · {p.teamName || p.departmentName} · chờ <b>{p.fullName}</b> ({p.stepName})</span>
                          <span className="shrink-0 text-xs tabular-nums text-slate-500">{fmtWait(p.waitHours)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Card>

            <Card title="Cần nhắc" sub="Phiếu đã qua ngày tăng ca mà chưa báo thực hiện, và phiếu đã báo chờ xác nhận" data-follow>
              {!data.notReported.length && !data.notConfirmed.length ? <Empty>Không có phiếu nào cần nhắc</Empty> : (
                <ul className="divide-y divide-slate-100 text-sm">
                  {[...data.notReported, ...data.notConfirmed].slice(0, 30).map((p) => (
                    <li key={p.planId}>
                      <Link to={planLink(p.planId)} className="flex items-center gap-2 py-1.5 hover:bg-slate-50">
                        <span className="w-16 shrink-0 tabular-nums text-slate-500">{p.code}</span>
                        <span className="min-w-0 flex-1 truncate">{fmtDay(p.workDate)} · {p.teamName || p.departmentName} · {p.creatorName}</span>
                        <StatusChip status={p.status} className="shrink-0" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="mt-3 grid gap-3 lg:grid-cols-3">
            <Card title="Nhân viên tăng ca nhiều nhất" sub="10 người, theo giờ trong kỳ" className="lg:col-span-2" data-top>
              {!data.topEmployees.length ? <Empty>Chưa có ai được chọn đích danh trong kỳ</Empty> : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[480px] text-sm">
                    <thead className="text-xs text-slate-500"><tr><th className="py-1 text-left font-semibold">Nhân viên</th><th className="py-1 text-left font-semibold">Phòng / tổ</th><th className="py-1 text-right font-semibold">Số ngày</th><th className="py-1 text-right font-semibold">Vắng</th><th className="py-1 text-right font-semibold">Giờ</th></tr></thead>
                    <tbody className="divide-y divide-slate-100 tabular-nums">
                      {data.topEmployees.map((e) => (
                        <tr key={e.key}>
                          <td className="py-1.5">{e.fullName}{e.msnv && <span className="text-xs text-slate-400"> · {e.msnv}</span>}</td>
                          <td className="py-1.5 text-slate-600">{[e.teamName, e.departmentName].filter(Boolean).join(" · ")}</td>
                          <td className="py-1.5 text-right">{e.days}</td>
                          <td className={cn("py-1.5 text-right", e.absent && "text-red-600")}>{e.absent || ""}</td>
                          <td className="py-1.5 text-right font-semibold">{fmtNum(e.hours)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
            <Card title="Phiếu trong kỳ theo trạng thái" data-status-counts>
              <ul className="space-y-1.5">
                {STATUS_ORDER.map((s) => (
                  <li key={s} className="flex items-center justify-between gap-2 text-sm">
                    <StatusChip status={s} />
                    <span className="tabular-nums font-semibold text-slate-800">{data.status[s] || 0}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </Refreshing>
      )}
    </Page>
  );
}
