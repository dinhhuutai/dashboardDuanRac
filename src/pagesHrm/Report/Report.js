// Tổng hợp tăng ca (admin module 20 + người duyệt): khoảng ngày / phòng / tổ → số liệu, theo ngày · theo tổ · theo nhân viên · danh sách phiếu;
// xuất Excel bảng tổng hợp (+ tuỳ chọn mỗi phiếu 1 trang theo mẫu giấy). Bộ lọc nằm trên URL (chia sẻ / quay lại được).
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { CalendarDays, Clock, FileSpreadsheet, ListChecks, Users } from "lucide-react";
import config from "~/config";
import { Button, EmptyState, ErrorBox, Refreshing, TableSkeleton, Toggle, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { useHr } from "../shared/store";
import { addDays, fmtDay, fmtNum, norm, planCode, todayYmd } from "../shared/meta";
import { KpiTile, Page, Pills, StatusChip } from "../shared/components";
import { exportReportExcel } from "../shared/formSheet";

const R = config.routes;
const monthStart = (ymd) => `${ymd.slice(0, 7)}-01`;
const monthEnd = (ymd) => addDays(monthStart(addDays(monthStart(ymd), 32)), -1);
function presets() {
  const t = todayYmd();
  const d = new Date(`${t}T00:00:00`);
  const mon = addDays(t, -((d.getDay() + 6) % 7));
  const lastMonth = addDays(monthStart(t), -1);
  return [
    ["today", "Hôm nay", t, t],
    ["week", "Tuần này", mon, addDays(mon, 6)],
    ["month", "Tháng này", monthStart(t), monthEnd(t)],
    ["lastMonth", "Tháng trước", monthStart(lastMonth), lastMonth],
  ];
}
const th = "whitespace-nowrap px-3 py-2 text-left text-xs font-semibold text-slate-500";
const thr = cn(th, "text-right");
const td = "px-3 py-2";
const tdr = "px-3 py-2 text-right tabular-nums";

function Table({ head, children, min = 640 }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full text-sm" style={{ minWidth: min }}>
        <thead className="border-b border-slate-200 bg-slate-50/60"><tr>{head}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

export default function Report() {
  const boot = useHr((s) => s.boot);
  const me = boot?.me;
  const [params, setParams] = useSearchParams();
  const P0 = presets();
  const from = params.get("from") || P0[2][2];
  const to = params.get("to") || P0[2][3];
  const departmentId = params.get("departmentId") || "";
  const teamId = params.get("teamId") || "";
  const include = params.get("include") === "all" ? "all" : "counted";
  const tab = params.get("tab") || "team";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [q, setQ] = useState("");
  const [withForms, setWithForms] = useState(false);
  const [exporting, setExporting] = useState(false);
  const seq = useRef(0);

  const set = (patch) => {
    const n = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) n.set(k, v); else n.delete(k); }
    setParams(n, { replace: true });
  };
  const departments = useMemo(() => (boot?.departments || []).filter((d) => me?.isAdmin || me?.scopeAll || me?.deptIds?.includes(d.departmentId)), [boot, me]);
  const teams = useMemo(() => (boot?.teams || []).filter((t) => t.departmentId === Number(departmentId)), [boot, departmentId]);

  useEffect(() => {
    const my = ++seq.current;
    setLoading(true);
    hrApi.report({ from, to, departmentId: departmentId || undefined, teamId: teamId || undefined, include })
      .then((d) => { if (my === seq.current) { setData(d); setError(null); } })
      .catch((e) => { if (my === seq.current) setError(errorMessage(e)); })
      .finally(() => { if (my === seq.current) setLoading(false); });
  }, [from, to, departmentId, teamId, include]);

  const preset = P0.find(([, , a, b]) => a === from && b === to)?.[0];
  const employees = useMemo(() => {
    if (!data) return [];
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    return data.byEmployee.filter((e) => words.every((w) => norm(`${e.fullName} ${e.msnv || ""} ${e.teamName || ""}`).includes(w)));
  }, [data, q]);
  const scopeText = [departments.find((d) => d.departmentId === Number(departmentId))?.name, teams.find((t) => t.teamId === Number(teamId))?.name].filter(Boolean).join(" · ");

  const doExport = async () => {
    setExporting(true);
    try { await exportReportExcel(data, { withForms, scopeText }); } catch (e) { toast.error(e.message || "Không xuất được Excel"); } finally { setExporting(false); }
  };

  return (
    <Page wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h1 className="flex-1 text-xl font-bold text-slate-900 sm:text-2xl">Tổng hợp tăng ca</h1>
        <label className="hidden items-center gap-2 text-sm text-slate-600 sm:flex">
          <input type="checkbox" checked={withForms} onChange={(e) => setWithForms(e.target.checked)} className="h-4 w-4 accent-blue-700" /> Kèm mẫu giấy từng phiếu
        </label>
        <Button icon={FileSpreadsheet} loading={exporting} disabled={!data || !data.totals.plans} onClick={doExport} data-export>Xuất Excel</Button>
      </div>

      {/* bộ lọc */}
      <div className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-white p-3">
        <Pills value={preset || "custom"} onChange={(k) => { const p = P0.find((x) => x[0] === k); if (p) set({ from: p[2], to: p[3] }); }}
          items={[...P0.map(([k, label]) => [k, label]), ...(preset ? [] : [["custom", "Tuỳ chọn"]])]} />
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
          <label className="text-xs text-slate-500">Từ ngày<input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value })} className={cn(inputCls, "mt-0.5")} data-f="from" /></label>
          <label className="text-xs text-slate-500">Đến ngày<input type="date" value={to} onChange={(e) => e.target.value && set({ to: e.target.value })} className={cn(inputCls, "mt-0.5")} data-f="to" /></label>
          <label className="text-xs text-slate-500">Phòng ban
            <select value={departmentId} onChange={(e) => set({ departmentId: e.target.value, teamId: "" })} className={cn(inputCls, "mt-0.5")}>
              <option value="">Tất cả</option>
              {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
            </select>
          </label>
          <label className="text-xs text-slate-500">Tổ
            <select value={teamId} onChange={(e) => set({ teamId: e.target.value })} disabled={!teams.length} className={cn(inputCls, "mt-0.5")}>
              <option value="">Tất cả</option>
              {teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
            </select>
          </label>
          <div className="col-span-2 flex items-end pb-1 lg:col-span-1">
            <Toggle checked={include === "all"} onChange={(v) => set({ include: v ? "all" : "" })} label="Tính cả phiếu chưa duyệt" />
          </div>
        </div>
        <p className="text-xs text-slate-500">Phiếu đã báo thực hiện → tính giờ / người <b>thực tế</b>; phiếu mới duyệt → tính theo <b>kế hoạch</b>. Không tính phiếu bị từ chối / đã huỷ.</p>
      </div>

      {error && <ErrorBox message={error} />}
      {!data && !error && <TableSkeleton rows={6} cols={5} />}
      {data && (
        <Refreshing active={loading}>
          <div className="mb-3 grid grid-cols-2 gap-2 lg:grid-cols-4" data-kpis>
            <KpiTile label="Phiếu tăng ca" value={fmtNum(data.totals.plans)} icon={ListChecks} tone="blue" />
            <KpiTile label="Lượt người" value={fmtNum(data.totals.people)} icon={Users} />
            <KpiTile label="Giờ công" value={fmtNum(data.totals.manHours)} icon={Clock} tone="violet" />
            <KpiTile label="SL thực hiện" value={fmtNum(data.totals.actualQty)} icon={CalendarDays} tone="green" />
          </div>
          {data.truncated && <p className="mb-2 text-sm text-amber-700">Quá nhiều phiếu — chỉ tính 5.000 phiếu đầu. Thu hẹp khoảng ngày.</p>}

          <div className="mb-2">
            <Pills value={tab} onChange={(k) => set({ tab: k === "team" ? "" : k })}
              items={[["team", "Theo tổ", data.byTeam.length], ["employee", "Theo nhân viên", data.byEmployee.length], ["day", "Theo ngày", data.byDay.length], ["plans", "Danh sách phiếu", data.plans.length]]} />
          </div>

          {!data.totals.plans ? (
            <EmptyState icon={ListChecks} title="Không có phiếu tăng ca nào trong kỳ này">Đổi khoảng ngày hoặc bật "Tính cả phiếu chưa duyệt".</EmptyState>
          ) : tab === "team" ? (
            <Table min={760} head={<><th className={th}>Phòng ban</th><th className={th}>Tổ</th><th className={thr}>Số ngày</th><th className={thr}>Số phiếu</th><th className={thr}>Lượt người</th><th className={thr}>Giờ công</th><th className={thr}>Giờ công KH</th><th className={thr}>SL thực hiện</th></>}>
              {data.byTeam.map((t) => (
                <tr key={t.key} data-team-row>
                  <td className={td}>{t.departmentName}</td><td className={cn(td, "font-medium text-slate-800")}>{t.teamName || "—"}</td>
                  <td className={tdr}>{t.days}</td><td className={tdr}>{t.plans}</td><td className={tdr}>{fmtNum(t.people)}</td>
                  <td className={cn(tdr, "font-semibold")}>{fmtNum(t.manHours)}</td><td className={cn(tdr, "text-slate-500")}>{fmtNum(t.plannedManHours)}</td><td className={tdr}>{fmtNum(t.actualQty)}</td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold"><td className={td} colSpan={3}>Tổng cộng</td><td className={tdr}>{data.totals.plans}</td><td className={tdr}>{fmtNum(data.byTeam.reduce((s, t) => s + t.people, 0))}</td><td className={tdr}>{fmtNum(data.totals.manHours)}</td><td className={tdr}>{fmtNum(data.totals.plannedManHours)}</td><td className={tdr}>{fmtNum(data.totals.actualQty)}</td></tr>
            </Table>
          ) : tab === "employee" ? (
            <>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, MSNV, tổ…" className={cn(inputCls, "mb-2 max-w-sm")} />
              <p className="mb-2 text-xs text-slate-500">Chỉ tính người được chọn đích danh trên phiếu (dòng chỉ ghi số người không có tên).</p>
              <Table min={760} head={<><th className={th}>#</th><th className={th}>Họ và tên</th><th className={th}>MSNV</th><th className={th}>Tổ / phòng</th><th className={thr}>Số ngày</th><th className={thr}>Số ca</th><th className={thr}>Vắng</th><th className={thr}>Tổng giờ</th></>}>
                {employees.map((e, i) => (
                  <tr key={e.key} data-emp-row>
                    <td className={cn(td, "tabular-nums text-slate-400")}>{i + 1}</td><td className={cn(td, "font-medium text-slate-800")}>{e.fullName}</td><td className={cn(td, "tabular-nums")}>{e.msnv || ""}</td>
                    <td className={cn(td, "text-slate-600")}>{e.teamName || e.departmentName}</td><td className={tdr}>{e.days}</td><td className={tdr}>{e.shifts}</td>
                    <td className={cn(tdr, e.absent ? "text-red-600" : "text-slate-300")}>{e.absent || "—"}</td><td className={cn(tdr, "font-semibold")}>{fmtNum(e.hours)}</td>
                  </tr>
                ))}
              </Table>
            </>
          ) : tab === "day" ? (
            <Table head={<><th className={th}>Ngày</th><th className={thr}>Số phiếu</th><th className={thr}>Số dòng</th><th className={thr}>Lượt người</th><th className={thr}>Giờ công</th><th className={thr}>SL thực hiện</th></>}>
              {data.byDay.map((d) => (
                <tr key={d.workDate} data-day-row>
                  <td className={cn(td, "font-medium")}><button type="button" className="hover:text-blue-700 hover:underline" onClick={() => set({ from: d.workDate, to: d.workDate, tab: "plans" })}>{fmtDay(d.workDate)}</button></td>
                  <td className={tdr}>{d.plans}</td><td className={tdr}>{d.lines}</td><td className={tdr}>{fmtNum(d.people)}</td><td className={cn(tdr, "font-semibold")}>{fmtNum(d.manHours)}</td><td className={tdr}>{fmtNum(d.actualQty)}</td>
                </tr>
              ))}
            </Table>
          ) : (
            <Table min={820} head={<><th className={th}>Mã</th><th className={th}>Ngày</th><th className={th}>Tổ / phòng</th><th className={th}>Người lập</th><th className={thr}>Người</th><th className={thr}>Giờ công</th><th className={th}>Trạng thái</th></>}>
              {data.plans.map((p) => {
                const act = ["reported", "confirmed"].includes(p.status);
                return (
                  <tr key={p.planId}>
                    <td className={td}><Link to={`${R.hrOtView}/${p.planId}`} className="font-semibold tabular-nums text-blue-700 hover:underline">{planCode(p.planId)}</Link></td>
                    <td className={td}>{fmtDay(p.workDate)}</td><td className={td}>{p.teamName || p.departmentName}</td><td className={cn(td, "text-slate-600")}>{p.creatorName}</td>
                    <td className={tdr}>{act ? p.actualPeople : p.plannedPeople}</td><td className={tdr}>{fmtNum(act ? p.actualHours : p.plannedHours)}</td>
                    <td className={td}><StatusChip status={p.status} /></td>
                  </tr>
                );
              })}
            </Table>
          )}
        </Refreshing>
      )}
    </Page>
  );
}
