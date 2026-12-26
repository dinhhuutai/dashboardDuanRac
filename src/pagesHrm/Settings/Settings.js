// Trang quản trị (CHỈ admin module 20): danh sách người duyệt tăng ca 4 cấp như 4 ô ký của mẫu giấy —
// Tổ trưởng → Trưởng bộ phận → TP Sản xuất → Lãnh đạo. Mỗi người gán cho 1 phòng ban hoặc "mọi phòng".
// Khi lập phiếu, người lập CHỌN 1 người mỗi cấp trong danh sách (người của phòng đó + người "mọi phòng").
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus, Search, Trash2 } from "lucide-react";
import { Button, ErrorBox, IconButton, Modal, Skeleton, cn, confirmDialog, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { ensureDirectory, useHr } from "../shared/store";
import { norm } from "../shared/meta";
import { Avatar, Page } from "../shared/components";

const EMPTY = [];

function AddDialog({ open, onClose, steps, departments, initial, onSaved }) {
  const dir = useHr((s) => s.dir);
  const [stepNo, setStepNo] = useState(1);
  const [dept, setDept] = useState("");
  const [picked, setPicked] = useState([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    ensureDirectory().catch(() => {});
    setStepNo(initial?.stepNo || 1);
    setDept(initial?.departmentId ? String(initial.departmentId) : "");
    setPicked([]);
    setQ("");
  }, [open, initial]);
  const results = useMemo(() => {
    if (!dir) return [];
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const ids = new Set(picked.map((u) => u.id));
    return dir.filter((u) => !ids.has(u.id) && words.every((w) => norm(`${u.name} ${u.msnv || ""} ${u.dept || ""}`).includes(w))).slice(0, 20);
  }, [dir, q, picked]);
  const save = async () => {
    if (!picked.length) return toast.error("Chọn người duyệt");
    setBusy(true);
    try {
      const r = await hrApi.addApprovers({ stepNo, departmentId: dept ? Number(dept) : null, userIds: picked.map((u) => u.id) });
      toast.success(r.added ? `Đã thêm ${r.added} người` : "Những người này đã có sẵn");
      onSaved();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title="Thêm người duyệt tăng ca"
      footer={<><Button variant="secondary" onClick={onClose}>Đóng</Button><Button loading={busy} onClick={save} data-save-approver>Thêm</Button></>}>
      <div className="space-y-3">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="text-sm font-medium text-slate-700">Cấp duyệt
            <select value={stepNo} onChange={(e) => setStepNo(Number(e.target.value))} className={cn(inputCls, "mt-1")} data-f="stepNo">
              {steps.map((s) => <option key={s.stepNo} value={s.stepNo}>Cấp {s.stepNo} — {s.name}</option>)}
            </select>
          </label>
          <label className="text-sm font-medium text-slate-700">Duyệt cho
            <select value={dept} onChange={(e) => setDept(e.target.value)} className={cn(inputCls, "mt-1")} data-f="dept">
              <option value="">Mọi phòng ban</option>
              {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
            </select>
          </label>
        </div>
        {picked.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {picked.map((u) => (
              <span key={u.id} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 py-0.5 pl-0.5 pr-1.5 text-sm">
                <Avatar name={u.name} src={u.avatar} size={22} /> {u.name}
                <button type="button" onClick={() => setPicked(picked.filter((x) => x.id !== u.id))} className="text-slate-400 hover:text-slate-700" aria-label={`Bỏ ${u.name}`}>×</button>
              </span>
            ))}
          </div>
        )}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, MSNV…" className={cn(inputCls, "pl-9")} autoFocus data-approver-search />
        </div>
        <ul className="max-h-56 overflow-y-auto rounded-lg border border-slate-100">
          {!dir && <li className="px-3 py-2 text-sm text-slate-400">Đang tải danh bạ…</li>}
          {dir && q.trim() && !results.length && <li className="px-3 py-2 text-sm text-slate-400">Không thấy ai</li>}
          {results.map((u) => (
            <li key={u.id}>
              <button type="button" onClick={() => { setPicked([...picked, u]); setQ(""); }} className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-slate-50">
                <Avatar name={u.name} src={u.avatar} size={26} />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm">{u.name}</span><span className="block truncate text-xs text-slate-400">{[u.msnv, u.dept].filter(Boolean).join(" · ")}</span></span>
              </button>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">Người chưa có quyền module Nhân sự sẽ được cấp quyền "nhân viên" để vào duyệt.</p>
      </div>
    </Modal>
  );
}

export default function Settings() {
  const boot = useHr((s) => s.boot);
  const steps = boot?.steps || EMPTY;
  const departments = boot?.departments || EMPTY;
  const [rows, setRows] = useState(null);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(null);
  const [removing, setRemoving] = useState(null);

  const load = useCallback(async () => {
    try { setRows(await hrApi.approvers()); setError(null); } catch (e) { setError(errorMessage(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // phòng nào thiếu người ở cấp nào (không có người riêng lẫn người "mọi phòng")
  const gaps = useMemo(() => {
    if (!rows) return [];
    const has = (step, deptId) => rows.some((r) => r.stepNo === step && r.isActive && (r.departmentId === deptId || r.departmentId === null));
    return departments.map((d) => ({ d, miss: steps.filter((s) => !has(s.stepNo, d.departmentId)) })).filter((x) => x.miss.length);
  }, [rows, departments, steps]);

  const remove = async (r) => {
    if (!(await confirmDialog({ title: "Bỏ người duyệt", message: `Bỏ ${r.fullName} khỏi ${r.stepName} (${r.departmentName || "mọi phòng"})? Phiếu đang chờ người này vẫn giữ nguyên.`, confirmText: "Bỏ", danger: true }))) return;
    setRemoving(r.approverId);
    try { await hrApi.removeApprover(r.approverId); await load(); } catch (e) { toast.error(errorMessage(e)); } finally { setRemoving(null); }
  };

  return (
    <Page wide>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="flex-1">
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Người duyệt tăng ca</h1>
          <p className="text-sm text-slate-500">Người lập phiếu chọn 1 người ở mỗi cấp trong danh sách dưới đây (người của phòng + người "Mọi phòng ban"); phiếu đi lần lượt 4 cấp.
            Người lập tự chọn chính mình (vd tổ trưởng tự lập) thì cấp đó coi như đã ký. Trưởng bộ phận xác nhận kết quả thực hiện.</p>
        </div>
        <Button icon={Plus} onClick={() => setAdding({})} data-add-approver>Thêm người duyệt</Button>
      </div>

      {error && <ErrorBox message={error} onRetry={load} />}
      {!rows && !error && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-48 w-full rounded-xl" />)}</div>}
      {rows && (
        <>
          {gaps.length > 0 && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" data-gaps>
              <p className="flex items-center gap-1.5 font-semibold"><AlertTriangle className="h-4 w-4" /> Phòng chưa đủ người duyệt — phòng này chưa gửi phiếu tăng ca được</p>
              <ul className="mt-1 space-y-0.5">
                {gaps.map(({ d, miss }) => <li key={d.departmentId}>{d.name}: thiếu {miss.map((s) => s.name).join(", ")}</li>)}
              </ul>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {steps.map((s) => {
              const list = rows.filter((r) => r.stepNo === s.stepNo);
              const groups = [];
              for (const r of list) {
                const k = r.departmentId || 0;
                let g = groups.find((x) => x.k === k);
                if (!g) groups.push((g = { k, name: r.departmentName || "Mọi phòng ban", rows: [] }));
                g.rows.push(r);
              }
              return (
                <section key={s.stepNo} className="rounded-xl border border-slate-200 bg-white" data-step={s.stepNo}>
                  <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">{s.stepNo}</span>
                    <h2 className="flex-1 font-semibold text-slate-800">{s.name}</h2>
                    <button type="button" onClick={() => setAdding({ stepNo: s.stepNo })} className="rounded p-1 text-blue-700 hover:bg-blue-50" aria-label={`Thêm người duyệt ${s.name}`}><Plus className="h-4 w-4" /></button>
                  </div>
                  {!groups.length && <p className="px-3 py-6 text-center text-sm text-slate-400">Chưa có ai</p>}
                  {groups.map((g) => (
                    <div key={g.k} className="border-b border-slate-50 px-3 py-2 last:border-0">
                      <p className={cn("mb-1 text-xs font-semibold", g.k ? "text-slate-500" : "text-blue-700")}>{g.name}</p>
                      {g.rows.map((r) => (
                        <div key={r.approverId} className="flex items-center gap-2 py-1" data-approver={r.fullName}>
                          <Avatar name={r.fullName} src={r.avatar} size={26} />
                          <span className={cn("min-w-0 flex-1 truncate text-sm", !r.isActive && "text-slate-400 line-through")}>{r.fullName}{!r.isActive && " (đã khoá)"}</span>
                          <IconButton icon={Trash2} title="Bỏ" danger loading={removing === r.approverId} onClick={() => remove(r)} />
                        </div>
                      ))}
                    </div>
                  ))}
                </section>
              );
            })}
          </div>
        </>
      )}
      <AddDialog open={!!adding} initial={adding} onClose={() => setAdding(null)} steps={steps} departments={departments}
        onSaved={() => { setAdding(null); load(); }} />
    </Page>
  );
}
