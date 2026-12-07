// Thành phần giao diện dùng chung của module 20 "Nhân sự (HRM)" (Tailwind, ưu tiên điện thoại).
// Dùng lại khối chung của module 19: Page, Avatar, Pills, KpiTile, useIsDesktop.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Clock, Search, UserPlus, Users, X } from "lucide-react";
import config from "~/config";
import { cn, inputCls } from "~/pagesForm/shared/ui";
import { Avatar } from "~/pagesIncident/shared/components";
import { ACTUAL, STATUS, fmtDay, fmtNum, norm, planCode } from "./meta";
import { ensureDirectory, useHr } from "./store";

export { Page, Avatar, Pills, KpiTile, useIsDesktop } from "~/pagesIncident/shared/components";

const R = config.routes;

/** Trạng thái = chấm màu + chữ */
export function StatusChip({ status, className }) {
  const s = STATUS[status] || STATUS.pending;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium", s.text, className)} data-status={status}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", s.dot)} /> {s.label}
    </span>
  );
}

/** Người + giờ công: kế hoạch, hoặc thực tế khi đã báo */
export function PlanFigures({ p, className }) {
  const actual = ACTUAL.includes(p.status) && p.actualHours !== null && p.actualHours !== undefined;
  return (
    <span className={cn("inline-flex items-center gap-3 whitespace-nowrap text-xs tabular-nums text-slate-600", className)}>
      <span className="inline-flex items-center gap-1"><Users className="h-3.5 w-3.5 text-slate-400" />{actual ? p.actualPeople : p.plannedPeople}</span>
      <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-slate-400" />{fmtNum(actual ? p.actualHours : p.plannedHours)} giờ công</span>
      {actual && <span className="text-[11px] text-emerald-700">thực tế</span>}
    </span>
  );
}

/** 1 phiếu dạng thẻ (điện thoại) */
export function PlanCard({ p }) {
  return (
    <Link to={`${R.hrOtView}/${p.planId}`} data-plan={p.planId}
      className={cn("block rounded-xl border bg-white p-3 transition active:bg-slate-50",
        p.status === "returned" ? "border-orange-200" : "border-slate-200 hover:border-blue-300")}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold leading-snug text-slate-900">{fmtDay(p.workDate)}</p>
          <p className="truncate text-sm text-slate-600">{[p.teamName, p.departmentName].filter(Boolean).join(" · ")}</p>
        </div>
        <StatusChip status={p.status} />
      </div>
      {p.items && <p className="mt-1 line-clamp-2 text-sm text-slate-700">{p.items}</p>}
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
        {p.startTime && <span className="tabular-nums">{p.startTime} – {p.endTime}</span>}
        <PlanFigures p={p} />
        <span className="ml-auto tabular-nums text-slate-400">{planCode(p.planId)} · {p.creatorName}</span>
      </div>
      {p.status === "pending" && p.waitingFor && <p className="mt-1 truncate text-xs text-amber-700">Chờ: {p.waitingFor}</p>}
    </Link>
  );
}

/** Danh sách phiếu dạng bảng (máy tính) */
export function PlanTable({ rows }) {
  const th = "whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-slate-500";
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[1000px] text-sm" data-plan-table>
        <thead className="border-b border-slate-200 bg-slate-50/60">
          <tr>
            <th className={th}>Mã</th><th className={th}>Ngày tăng ca</th><th className={th}>Phòng / tổ</th><th className={cn(th, "w-[26%]")}>Mã hàng / công việc</th>
            <th className={th}>Giờ</th><th className={th}>Người · giờ công</th><th className={th}>Người lập</th><th className={th}>Trạng thái</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((p) => {
            const to = `${R.hrOtView}/${p.planId}`;
            return (
              <tr key={p.planId} className="align-top hover:bg-slate-50" data-plan={p.planId}>
                <td className="whitespace-nowrap px-3 py-2.5"><Link to={to} className="font-semibold tabular-nums text-blue-700 hover:underline">{planCode(p.planId)}</Link></td>
                <td className="whitespace-nowrap px-3 py-2.5 font-medium text-slate-800"><Link to={to} className="hover:text-blue-700">{fmtDay(p.workDate)}</Link></td>
                <td className="px-3 py-2.5 text-slate-700">
                  <span className="block max-w-[180px] truncate">{p.teamName || p.departmentName}</span>
                  {p.teamName && <span className="block max-w-[180px] truncate text-xs text-slate-400">{p.departmentName}</span>}
                </td>
                <td className="px-3 py-2.5"><Link to={to} className="line-clamp-2 break-words text-slate-800 hover:text-blue-700">{p.items || "—"}</Link></td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-600">{p.startTime ? `${p.startTime} – ${p.endTime}` : ""}</td>
                <td className="px-3 py-2.5"><PlanFigures p={p} /></td>
                <td className="px-3 py-2.5 text-slate-700"><span className="block max-w-[150px] truncate">{p.creatorName}</span></td>
                <td className="px-3 py-2.5">
                  <StatusChip status={p.status} />
                  {p.status === "pending" && p.waitingFor && <span className="mt-0.5 block max-w-[170px] truncate text-[11px] text-slate-400">Chờ: {p.waitingFor}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Chọn nhân viên tăng ca của 1 dòng: tìm theo tên / MSNV / tổ, "Thêm cả tổ", hoặc gõ tên người chưa có tài khoản.
 * value: [{ userId, fullName, msnv }]
 */
export function WorkerPicker({ value, onChange, teamId, departmentId, compact }) {
  const dir = useHr((s) => s.dir);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => { ensureDirectory().catch(() => {}); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); };
  }, [open]);
  const chosen = useMemo(() => new Set(value.filter((w) => w.userId).map((w) => w.userId)), [value]);
  const results = useMemo(() => {
    if (!dir) return [];
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    const out = [];
    // người cùng tổ lên trước
    const ordered = teamId ? [...dir.filter((u) => u.teamId === teamId), ...dir.filter((u) => u.teamId !== teamId)] : dir;
    for (const u of ordered) {
      if (chosen.has(u.id)) continue;
      const hay = norm(`${u.name} ${u.msnv || ""} ${u.team || ""} ${u.dept || ""}`);
      if (words.every((w) => hay.includes(w))) out.push(u);
      if (out.length >= 40) break;
    }
    return out;
  }, [dir, q, chosen, teamId]);
  const teamMates = useMemo(() => (dir && teamId ? dir.filter((u) => u.teamId === teamId && !chosen.has(u.id)) : []), [dir, teamId, chosen]);
  const deptOnly = !teamId && departmentId;

  const add = (u) => onChange([...value, { userId: u.id, fullName: u.name, msnv: u.msnv || null }]);
  const addName = () => {
    const name = q.trim();
    if (!name) return;
    if (value.some((w) => !w.userId && norm(w.fullName) === norm(name))) return;
    onChange([...value, { userId: null, fullName: name, msnv: null }]);
    setQ("");
  };
  const remove = (i) => onChange(value.filter((_, k) => k !== i));

  return (
    <div ref={box} className="space-y-2" data-worker-picker>
      {value.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {value.map((w, i) => (
            <span key={`${w.userId || w.fullName}-${i}`} className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-slate-200 bg-white py-0.5 pl-0.5 pr-1.5 text-sm" data-worker={w.fullName}>
              <Avatar name={w.fullName} size={22} />
              <span className="min-w-0 truncate text-slate-800">{w.fullName}</span>
              {!w.userId && <span className="text-[10px] text-slate-400">(chưa có TK)</span>}
              <button type="button" onClick={() => remove(i)} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label={`Bỏ ${w.fullName}`}><X className="h-3.5 w-3.5" /></button>
            </span>
          ))}
          {value.length > 1 && <button type="button" onClick={() => onChange([])} className="text-xs text-slate-500 hover:text-red-600 hover:underline">Bỏ hết</button>}
        </div>
      )}
      <div className={cn("flex gap-2", compact ? "flex-col sm:flex-row" : "flex-col sm:flex-row")}>
        <div className="relative min-w-0 flex-1">
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (results[0]) { add(results[0]); setQ(""); } else addName(); } }}
              placeholder="Thêm nhân viên: tên, MSNV, tổ…" className={cn(inputCls, "pl-9")} />
          </label>
          {open && (
            <ul className="absolute inset-x-0 z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
              {!dir && <li className="px-3 py-3 text-sm text-slate-400">Đang tải danh bạ…</li>}
              {results.map((u) => (
                <li key={u.id}>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { add(u); setQ(""); }}
                    className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-slate-50">
                    <Avatar name={u.name} src={u.avatar} size={26} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm text-slate-800">{u.name}</span>
                      <span className="block truncate text-xs text-slate-400">{[u.msnv, u.team || u.dept].filter(Boolean).join(" · ")}</span>
                    </span>
                  </button>
                </li>
              ))}
              {dir && q.trim() && (
                <li>
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={addName}
                    className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-blue-700 hover:bg-blue-50">
                    <UserPlus className="h-4 w-4" /> Thêm "{q.trim()}" (người chưa có tài khoản)
                  </button>
                </li>
              )}
              {dir && !q.trim() && !results.length && <li className="px-3 py-3 text-sm text-slate-400">Đã chọn hết</li>}
            </ul>
          )}
        </div>
        {teamMates.length > 0 && (
          <button type="button" onClick={() => onChange([...value, ...teamMates.map((u) => ({ userId: u.id, fullName: u.name, msnv: u.msnv || null }))])}
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <Users className="h-4 w-4" /> Thêm cả tổ ({teamMates.length})
          </button>
        )}
      </div>
      {deptOnly && <p className="text-xs text-slate-400">Chọn tổ ở đầu phiếu để có nút "Thêm cả tổ".</p>}
    </div>
  );
}
