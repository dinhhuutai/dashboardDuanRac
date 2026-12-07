// Lập / sửa / gửi lại phiếu tăng ca (theo mẫu giấy "BẢNG KẾ HOẠCH TĂNG CA").
//   Đầu phiếu: ngày tăng ca, phòng ban, tổ (mặc định theo hồ sơ người lập), ghi chú.
//   Mỗi dòng = 1 mã hàng: mã hàng, CTY, công việc, giờ bắt đầu – kết thúc (tự tính số giờ, qua đêm được), thông tin đơn hàng (gập),
//   nhân viên: chọn đích danh (tìm / thêm cả tổ / gõ tên người chưa có tài khoản) HOẶC chỉ ghi số người.
//   ?copy=<id> — chép phiếu cũ (ngày = mai). Sửa: /hrm/ot/edit/:id (phiếu chưa ai duyệt hoặc bị trả lại).
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, ChevronDown, Copy, Plus, Send, Trash2, UserCheck, Users } from "lucide-react";
import config from "~/config";
import { Button, ErrorBox, Field, Skeleton, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { ensureBoot, refreshCounts, useHr } from "../shared/store";
import { addDays, fmtDay, fmtNum, hm, hoursBetween, planCode, todayYmd } from "../shared/meta";
import { Page, WorkerPicker } from "../shared/components";

const R = config.routes;
const EMPTY = [];
const ORDER_FIELDS = [
  ["fabricColor", "Màu vải"], ["fabricSize", "Kích vải"], ["printColor", "Màu in"], ["printTimes", "Số lần in", true],
  ["orderQty", "SL đơn", true], ["receivedQty", "SL nhận", true], ["remainingQty", "SL tồn", true], ["outputPerHour", "KHSX (SL/giờ)", true],
  ["unitName", "BP/Tổ (ghi trên phiếu)"],
];
let keySeq = 0;
const newKey = () => `k${++keySeq}`;
const blankLine = (prev) => ({
  key: newKey(), customer: "", itemCode: "", jobDesc: "", startTime: prev?.startTime || "17:00", endTime: prev?.endTime || "20:00",
  fabricColor: "", fabricSize: "", printColor: "", printTimes: "", orderQty: "", receivedQty: "", remainingQty: "", outputPerHour: "",
  unitName: prev?.unitName || "", note: "", named: prev ? prev.named : true, workers: [], requiredPeople: "", open: false,
});
const fromPlanLine = (l) => ({
  key: newKey(),
  ...Object.fromEntries(["customer", "itemCode", "jobDesc", "startTime", "endTime", "fabricColor", "fabricSize", "printColor", "unitName", "note"].map((k) => [k, l[k] || ""])),
  ...Object.fromEntries(["printTimes", "orderQty", "receivedQty", "remainingQty", "outputPerHour"].map((k) => [k, l[k] ?? ""])),
  named: (l.workers || []).length > 0,
  workers: (l.workers || []).map((w) => ({ userId: w.userId, fullName: w.fullName, msnv: w.msnv })),
  requiredPeople: l.workers?.length ? "" : String(l.requiredPeople || ""),
  open: ["fabricColor", "fabricSize", "printColor", "printTimes", "orderQty", "receivedQty", "remainingQty", "outputPerHour"].some((k) => l[k] !== null && l[k] !== ""),
});
const people = (l) => (l.named ? l.workers.length : Number(String(l.requiredPeople).replace(/\D/g, "")) || 0);

function LineCard({ l, i, count, teamId, departmentId, onChange, onRemove, onCopy }) {
  const set = (patch) => onChange({ ...l, ...patch });
  const h = hoursBetween(l.startTime, l.endTime);
  const n = people(l);
  return (
    <div className="rounded-xl border border-slate-200 bg-white" data-line={i + 1}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-3 py-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800">{i + 1}</span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-700">{l.itemCode || l.jobDesc || "Dòng mới"}</span>
        <span className="hidden text-xs tabular-nums text-slate-500 sm:inline">{n} người × {fmtNum(h)} giờ = <b className="text-slate-800">{fmtNum(n * (h || 0))}</b> giờ công</span>
        <button type="button" onClick={onCopy} title="Nhân bản dòng" className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Copy className="h-4 w-4" /></button>
        {count > 1 && <button type="button" onClick={onRemove} title="Xoá dòng" aria-label={`Xoá dòng ${i + 1}`} className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
      </div>
      <div className="space-y-3 p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label="Mã hàng"><input className={inputCls} value={l.itemCode} onChange={(e) => set({ itemCode: e.target.value })} placeholder="vd ST-2401" data-f="itemCode" /></Field>
          <Field label="CTY (khách hàng)"><input className={inputCls} value={l.customer} onChange={(e) => set({ customer: e.target.value })} data-f="customer" /></Field>
          <Field label="Công việc" className="col-span-2"><input className={inputCls} value={l.jobDesc} onChange={(e) => set({ jobDesc: e.target.value })} placeholder="vd In lụa 2 màu, ép nhiệt…" data-f="jobDesc" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Field label="Bắt đầu" required><input type="time" className={inputCls} value={l.startTime} onChange={(e) => set({ startTime: e.target.value })} data-f="startTime" /></Field>
          <Field label="Kết thúc" required><input type="time" className={inputCls} value={l.endTime} onChange={(e) => set({ endTime: e.target.value })} data-f="endTime" /></Field>
          <div className="col-span-2 flex items-end pb-2 text-sm text-slate-600">
            {h ? <span>= <b className="text-slate-900">{fmtNum(h)} giờ</b>{hm(l.endTime) && hm(l.startTime) && hm(l.endTime) <= hm(l.startTime) && <span className="text-amber-700"> (qua đêm)</span>}</span>
              : <span className="text-red-600">Giờ kết thúc phải khác giờ bắt đầu</span>}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-700">Nhân viên tăng ca</span>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 text-xs" role="group">
              <button type="button" onClick={() => set({ named: true })} data-mode="named"
                className={cn("inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium", l.named ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-50")}>
                <UserCheck className="h-3.5 w-3.5" /> Chọn từng người
              </button>
              <button type="button" onClick={() => set({ named: false })} data-mode="count"
                className={cn("inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium", !l.named ? "bg-blue-700 text-white" : "text-slate-600 hover:bg-slate-50")}>
                <Users className="h-3.5 w-3.5" /> Chỉ ghi số người
              </button>
            </div>
            <span className="text-xs text-slate-500">{n} người</span>
          </div>
          {l.named
            ? <WorkerPicker value={l.workers} onChange={(workers) => set({ workers })} teamId={teamId} departmentId={departmentId} />
            : (
              <div className="w-40">
                <input inputMode="numeric" className={inputCls} value={l.requiredPeople} onChange={(e) => set({ requiredPeople: e.target.value.replace(/[^\d]/g, "") })}
                  placeholder="Số người" aria-label="Số người yêu cầu" data-f="requiredPeople" />
              </div>
            )}
        </div>

        <div>
          <button type="button" onClick={() => set({ open: !l.open })} className="inline-flex items-center gap-1 text-sm font-medium text-blue-700 hover:underline" aria-expanded={l.open}>
            <ChevronDown className={cn("h-4 w-4 transition", l.open && "rotate-180")} /> Thông tin đơn hàng (màu vải, màu in, SL đơn / nhận / tồn, KHSX…)
          </button>
          {l.open && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {ORDER_FIELDS.map(([k, label, isNum]) => (
                <Field key={k} label={label}>
                  <input className={inputCls} inputMode={isNum ? "numeric" : undefined} value={l[k]} onChange={(e) => set({ [k]: e.target.value })} data-f={k} />
                </Field>
              ))}
            </div>
          )}
        </div>
        <Field label="Ghi chú"><input className={inputCls} value={l.note} onChange={(e) => set({ note: e.target.value })} data-f="note" /></Field>
      </div>
    </div>
  );
}

export default function PlanForm() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const copyId = params.get("copy");
  const navigate = useNavigate();
  const boot = useHr((s) => s.boot);
  const departments = boot?.departments || EMPTY;
  const teams = boot?.teams || EMPTY;
  const me = boot?.me;

  const [head, setHead] = useState(null); // { workDate, departmentId, teamId, note }
  const [lines, setLines] = useState([]);
  const [orig, setOrig] = useState(null); // phiếu đang sửa
  const [loadError, setLoadError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const b = await ensureBoot();
        const src = id || copyId ? await hrApi.plan(id || copyId) : null;
        if (!alive) return;
        if (id && !src.actions.includes("edit")) {
          setLoadError("Phiếu này đã có người duyệt / đã xử lý — không sửa được nữa.");
          return;
        }
        setOrig(id ? src : null);
        setHead({
          workDate: id ? src.workDate : addDays(todayYmd(), 1),
          departmentId: src?.departmentId || b.me.departmentId || "",
          teamId: src ? src.teamId || "" : b.me.teamId || "",
          note: src?.note || "",
        });
        setLines(src ? src.lines.map(fromPlanLine) : [blankLine()]);
      } catch (e) {
        if (alive) setLoadError(errorMessage(e));
      }
    })();
    return () => { alive = false; };
  }, [id, copyId]);

  const teamOptions = useMemo(() => teams.filter((t) => t.departmentId === Number(head?.departmentId)), [teams, head?.departmentId]);
  const totals = useMemo(() => {
    const names = new Set();
    let unnamed = 0;
    let mh = 0;
    for (const l of lines) {
      if (l.named) l.workers.forEach((w) => names.add(w.userId ? `u${w.userId}` : `n${w.fullName}`));
      else unnamed += people(l);
      mh += people(l) * (hoursBetween(l.startTime, l.endTime) || 0);
    }
    return { people: names.size + unnamed, manHours: mh };
  }, [lines]);

  const updateLine = (i, l) => setLines((xs) => xs.map((x, k) => (k === i ? l : x)));
  const addLine = () => setLines((xs) => [...xs, blankLine(xs[xs.length - 1])]);
  const copyLine = (i) => setLines((xs) => [...xs.slice(0, i + 1), { ...xs[i], key: newKey(), workers: [...xs[i].workers] }, ...xs.slice(i + 1)]);
  const removeLine = (i) => setLines((xs) => xs.filter((_, k) => k !== i));

  const submit = async () => {
    // kiểm nhanh phía trình duyệt — backend kiểm lại đầy đủ
    for (const [i, l] of lines.entries()) {
      if (!l.itemCode.trim() && !l.jobDesc.trim()) return toast.error(`Dòng ${i + 1}: nhập mã hàng hoặc công việc`);
      if (!hoursBetween(l.startTime, l.endTime)) return toast.error(`Dòng ${i + 1}: kiểm tra giờ bắt đầu / kết thúc`);
      if (!people(l)) return toast.error(`Dòng ${i + 1}: ${l.named ? "chọn nhân viên tăng ca" : "nhập số người"}`);
    }
    const body = {
      workDate: head.workDate,
      departmentId: Number(head.departmentId) || null,
      teamId: Number(head.teamId) || null,
      note: head.note,
      lines: lines.map(({ key, open, named, workers, requiredPeople, ...l }) => ({
        ...l,
        workers: named ? workers : [],
        requiredPeople: named ? workers.length : requiredPeople,
      })),
    };
    setSaving(true);
    try {
      const r = id ? await hrApi.updatePlan(id, body) : await hrApi.createPlan(body);
      toast.success(r.status === "approved" ? "Đã lưu — phiếu được duyệt luôn (bạn là người duyệt mọi cấp)" : id ? "Đã lưu và gửi duyệt lại" : "Đã gửi phiếu tăng ca đi duyệt");
      refreshCounts();
      navigate(`${R.hrOtView}/${id || r.planId}`, { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <Page><ErrorBox message={loadError} /><Link to={R.hrm} className="mt-3 inline-block text-sm text-blue-700 hover:underline">← Danh sách phiếu</Link></Page>;
  if (!head) return <Page><div className="space-y-3"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-32 w-full" /><Skeleton className="h-64 w-full" /></div></Page>;

  return (
    <Page wide>
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={() => navigate(-1)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Quay lại"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="flex-1 text-xl font-bold text-slate-900 sm:text-2xl">
          {id ? `Sửa phiếu ${planCode(id)}` : copyId ? `Lập phiếu (chép từ ${planCode(copyId)})` : "Lập phiếu tăng ca"}
        </h1>
      </div>
      {orig?.status === "returned" && (
        <div className="mb-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">
          Phiếu bị trả lại{(() => { const r = [...orig.approvals].reverse().find((a) => a.status === "returned"); return r ? ` bởi ${r.fullName}: "${r.note}"` : ""; })()} — sửa rồi bấm <b>Gửi lại</b>, phiếu sẽ được duyệt lại từ đầu.
        </div>
      )}

      <div className="mb-3 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Ngày tăng ca" required hint={head.workDate ? fmtDay(head.workDate) : ""}>
          <input type="date" className={inputCls} value={head.workDate} onChange={(e) => setHead({ ...head, workDate: e.target.value })} data-f="workDate" />
        </Field>
        <Field label="Phòng ban" required>
          <select className={inputCls} value={head.departmentId} onChange={(e) => setHead({ ...head, departmentId: e.target.value, teamId: "" })} data-f="departmentId">
            <option value="">— Chọn phòng ban —</option>
            {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
          </select>
        </Field>
        <Field label="Tổ">
          <select className={inputCls} value={head.teamId} onChange={(e) => setHead({ ...head, teamId: e.target.value })} disabled={!teamOptions.length} data-f="teamId">
            <option value="">{teamOptions.length ? "— Không chọn tổ —" : "Phòng này chưa có tổ"}</option>
            {teamOptions.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Ghi chú chung">
          <input className={inputCls} value={head.note} onChange={(e) => setHead({ ...head, note: e.target.value })} placeholder="vd Gấp đơn xuất 10/12" data-f="planNote" />
        </Field>
        {!me?.departmentId && <p className="text-xs text-slate-500 sm:col-span-2 lg:col-span-4">Hồ sơ của bạn chưa có phòng ban — chọn phòng ban của tổ tăng ca.</p>}
      </div>

      <div className="space-y-3">
        {lines.map((l, i) => (
          <LineCard key={l.key} l={l} i={i} count={lines.length} teamId={Number(head.teamId) || null} departmentId={Number(head.departmentId) || null}
            onChange={(x) => updateLine(i, x)} onRemove={() => removeLine(i)} onCopy={() => copyLine(i)} />
        ))}
        <button type="button" onClick={addLine} disabled={lines.length >= (boot?.limits?.lines || 50)} data-add-line
          className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-3 text-sm font-medium text-slate-600 hover:border-blue-400 hover:text-blue-700 disabled:opacity-40">
          <Plus className="h-4 w-4" /> Thêm dòng (mã hàng khác)
        </button>
      </div>

      {/* thanh gửi dính đáy — trên điện thoại nằm trên thanh tab */}
      <div className="sticky bottom-16 z-20 mt-4 flex items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur lg:bottom-3">
        <div className="min-w-0 flex-1 text-sm text-slate-600" data-totals>
          <span className="tabular-nums"><b className="text-slate-900">{lines.length}</b> dòng · <b className="text-slate-900">{totals.people}</b> người · <b className="text-slate-900">{fmtNum(totals.manHours)}</b> giờ công</span>
        </div>
        <Button icon={Send} loading={saving} onClick={submit} data-submit>{orig?.status === "returned" ? "Gửi lại" : id ? "Lưu" : "Gửi duyệt"}</Button>
      </div>
    </Page>
  );
}
