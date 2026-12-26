// Chi tiết phiếu tăng ca: tiến trình duyệt 4 cấp (Tổ trưởng → Trưởng bộ phận → TP Sản xuất → Lãnh đạo), đúng 1 khung "việc cần làm tiếp" theo vai trò, các dòng + người tăng ca,
// báo thực hiện (giờ thật, ai có mặt, SL thực hiện), xác nhận của quản lý, bình luận + lịch sử, In / Excel theo mẫu giấy.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, Ban, Check, CheckCheck, Copy, FileSpreadsheet, MessageSquare, Pencil, Printer, RotateCcw, Send, Timer, Trash2, Undo2, X,
} from "lucide-react";
import config from "~/config";
import { Button, ErrorBox, Modal, Skeleton, cn, confirmDialog, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { refreshCounts, useHr } from "../shared/store";
import { ACTUAL, APPROVAL, EVENT_TEXT, fmtDay, fmtFull, fmtNum, fmtWhen, hoursBetween, planCode, todayYmd } from "../shared/meta";
import { Avatar, Page, StatusChip, useIsDesktop } from "../shared/components";
import { exportPlanExcel, planPrintHtml, printHtml } from "../shared/formSheet";

const R = config.routes;
const ORDER_INFO = [
  ["customer", "CTY"], ["fabricColor", "Màu vải"], ["fabricSize", "Kích vải"], ["printColor", "Màu in"], ["printTimes", "Số lần in"],
  ["orderQty", "SL đơn"], ["receivedQty", "SL nhận"], ["remainingQty", "SL tồn"], ["outputPerHour", "KHSX/giờ"], ["unitName", "BP/Tổ"],
];
const isNum = (k) => ["printTimes", "orderQty", "receivedQty", "remainingQty", "outputPerHour"].includes(k);

/* ------------------------------ hộp nhập lý do ------------------------------ */
function NoteDialog({ open, title, label, required, confirmText, danger, onClose, onSubmit }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) setNote(""); }, [open]);
  const go = async () => {
    if (required && !note.trim()) return toast.error("Nhập lý do");
    setBusy(true);
    try { await onSubmit(note.trim()); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={title}
      footer={<><Button variant="secondary" onClick={onClose}>Đóng</Button><Button variant={danger ? "danger" : "primary"} loading={busy} onClick={go} data-dialog-ok>{confirmText}</Button></>}>
      <label className="block text-sm font-medium text-slate-700">{label}{required && <span className="text-red-500"> *</span>}</label>
      <textarea autoFocus rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={cn(inputCls, "mt-1")} data-dialog-note />
    </Modal>
  );
}

/* ------------------------------ tiến trình duyệt ------------------------------ */
function Flow({ plan }) {
  const steps = useMemo(() => {
    const by = new Map();
    for (const a of plan.approvals) {
      if (!by.has(a.stepNo)) by.set(a.stepNo, { stepNo: a.stepNo, name: a.stepName, rows: [] });
      by.get(a.stepNo).rows.push(a);
    }
    return [...by.values()];
  }, [plan.approvals]);
  const actual = ACTUAL.includes(plan.status);
  const items = [
    { name: "Lập phiếu", state: "done", who: plan.creatorName, when: plan.submittedAt },
    ...steps.map((s) => {
      const done = s.rows.filter((a) => a.status === "approved");
      const bad = s.rows.find((a) => a.status === "rejected" || a.status === "returned");
      const pend = s.rows.filter((a) => a.status === "pending");
      return {
        name: s.name,
        state: bad ? "bad" : done.length ? "done" : pend.length ? "now" : "wait",
        who: (bad ? [bad] : done.length ? done : s.rows).map((a) => a.fullName).join(", "),
        when: bad?.actedAt || done[done.length - 1]?.actedAt,
        label: bad ? APPROVAL[bad.status].label : done.length ? "Đã duyệt" : pend.length ? "Đang chờ" : "Chưa tới lượt",
        note: (bad || done[done.length - 1])?.note,
      };
    }),
    {
      name: "Thực hiện",
      state: plan.status === "confirmed" ? "done" : plan.status === "reported" ? "now" : "wait",
      who: plan.status === "confirmed" ? plan.confirmedByName : plan.reportedByName,
      when: plan.status === "confirmed" ? plan.confirmedAt : plan.reportedAt,
      label: plan.status === "confirmed" ? "QL đã xác nhận" : plan.status === "reported" ? "Chờ QL xác nhận" : plan.status === "approved" ? "Chưa báo" : "",
    },
  ];
  const dead = ["rejected", "cancelled"].includes(plan.status);
  return (
    <ol className="flex flex-col gap-0 sm:flex-row sm:gap-2" data-flow>
      {items.map((s, i) => (
        <li key={i} className="flex min-w-0 flex-1 gap-2.5 sm:flex-col sm:gap-1.5">
          <div className="flex flex-col items-center sm:flex-row">
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
              s.state === "done" ? "bg-emerald-600 text-white" : s.state === "bad" ? "bg-red-600 text-white" : s.state === "now" && !dead ? "bg-amber-500 text-white" : "bg-slate-200 text-slate-500")}>
              {s.state === "done" ? <Check className="h-4 w-4" /> : s.state === "bad" ? <X className="h-4 w-4" /> : i + 1}
            </span>
            {i < items.length - 1 && <span className={cn("w-0.5 flex-1 sm:h-0.5 sm:w-auto sm:flex-1", s.state === "done" ? "bg-emerald-300" : "bg-slate-200", "min-h-[14px] sm:ml-2 sm:min-h-0")} />}
          </div>
          <div className="min-w-0 pb-3 sm:pb-0">
            <p className="text-sm font-semibold text-slate-800">{s.name}</p>
            {s.who && <p className="truncate text-xs text-slate-600">{s.who}</p>}
            {(s.label || s.when) && <p className={cn("text-[11px]", s.state === "bad" ? "text-red-600" : s.state === "now" ? "text-amber-700" : "text-slate-400")}>{s.label}{s.when ? ` · ${fmtWhen(s.when)}` : ""}</p>}
            {s.note && <p className="mt-0.5 line-clamp-2 text-xs italic text-slate-500">"{s.note}"</p>}
          </div>
        </li>
      ))}
      {!actual && dead && <li className="self-center text-sm font-medium text-slate-500">{plan.status === "rejected" ? "Phiếu bị từ chối" : "Phiếu đã huỷ"}</li>}
    </ol>
  );
}

/* ------------------------------ các dòng ------------------------------ */
function WorkersList({ line, actual }) {
  if (!line.workers.length) return <span className="text-sm text-slate-600">{actual && line.actualPeople !== null ? <><b>{line.actualPeople}</b> / {line.requiredPeople} người (không ghi tên)</> : `${line.requiredPeople} người (không ghi tên)`}</span>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {line.workers.map((w) => {
        const absent = actual && w.attended === false;
        return (
          <span key={w.workerId} data-worker={w.fullName}
            className={cn("inline-flex items-center gap-1.5 rounded-lg border py-0.5 pl-0.5 pr-2 text-xs", absent ? "border-red-200 bg-red-50 text-red-700 line-through" : "border-slate-200 bg-white text-slate-700")}>
            <Avatar name={w.fullName} src={w.avatar} size={20} /> {w.fullName}
            {actual && !absent && w.actualHours !== null && Number(w.actualHours) !== Number(line.actualHours) && <span className="text-slate-400">{fmtNum(w.actualHours)}h</span>}
          </span>
        );
      })}
    </div>
  );
}

function LinesView({ plan }) {
  const desktop = useIsDesktop();
  const actual = ACTUAL.includes(plan.status);
  if (desktop) {
    const th = "whitespace-nowrap px-3 py-2 text-left text-xs font-semibold text-slate-500";
    return (
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full min-w-[900px] text-sm" data-lines>
          <thead className="border-b border-slate-200 bg-slate-50/60">
            <tr>
              <th className={th}>#</th><th className={th}>Mã hàng / công việc</th><th className={th}>Đơn hàng</th><th className={th}>Giờ</th>
              <th className={cn(th, "w-[34%]")}>Nhân viên</th><th className={th}>SL thực hiện</th><th className={th}>Ghi chú</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {plan.lines.map((l) => (
              <tr key={l.lineId} className="align-top" data-line={l.seq}>
                <td className="px-3 py-2.5 tabular-nums text-slate-400">{l.seq}</td>
                <td className="px-3 py-2.5">
                  <p className="font-semibold text-slate-900">{l.itemCode || "—"}{l.customer && <span className="ml-1.5 text-xs font-normal text-slate-500">{l.customer}</span>}</p>
                  {l.jobDesc && <p className="text-slate-600">{l.jobDesc}</p>}
                </td>
                <td className="px-3 py-2.5 text-xs text-slate-600">
                  {ORDER_INFO.filter(([k]) => k !== "customer" && l[k] !== null && l[k] !== "").map(([k, label]) => (
                    <span key={k} className="mr-2 inline-block whitespace-nowrap">{label}: <b className="text-slate-800">{isNum(k) ? fmtNum(l[k]) : l[k]}</b></span>
                  ))}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                  <p className="text-slate-800">{l.startTime} – {l.endTime} <span className="text-xs text-slate-400">({fmtNum(l.plannedHours)}h)</span></p>
                  {actual && l.actualStart && (l.actualStart !== l.startTime || l.actualEnd !== l.endTime) && <p className="text-xs text-emerald-700">Thực tế {l.actualStart} – {l.actualEnd}</p>}
                </td>
                <td className="px-3 py-2.5"><WorkersList line={l} actual={actual} /></td>
                <td className="px-3 py-2.5 tabular-nums">{actual && l.actualQty !== null ? <b>{fmtNum(l.actualQty)}</b> : <span className="text-slate-300">—</span>}</td>
                <td className="px-3 py-2.5 text-slate-600">
                  {l.note}
                  {l.managerNote && <p className="mt-1 text-xs text-violet-700">QL: {l.managerNote}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return (
    <div className="space-y-2" data-lines>
      {plan.lines.map((l) => (
        <div key={l.lineId} className="rounded-xl border border-slate-200 bg-white p-3" data-line={l.seq}>
          <div className="flex items-start gap-2">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[11px] font-bold text-slate-500">{l.seq}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-slate-900">{l.itemCode || l.jobDesc}{l.customer && <span className="ml-1.5 text-xs font-normal text-slate-500">{l.customer}</span>}</p>
              {l.itemCode && l.jobDesc && <p className="text-sm text-slate-600">{l.jobDesc}</p>}
            </div>
            <span className="whitespace-nowrap text-sm tabular-nums text-slate-700">{l.startTime}–{l.endTime}</span>
          </div>
          {actual && l.actualStart && (l.actualStart !== l.startTime || l.actualEnd !== l.endTime) && <p className="mt-1 text-xs text-emerald-700">Thực tế {l.actualStart} – {l.actualEnd}</p>}
          <div className="mt-2"><WorkersList line={l} actual={actual} /></div>
          {(ORDER_INFO.some(([k]) => k !== "customer" && l[k] !== null && l[k] !== "") || (actual && l.actualQty !== null)) && (
            <p className="mt-2 text-xs text-slate-500">
              {ORDER_INFO.filter(([k]) => k !== "customer" && l[k] !== null && l[k] !== "").map(([k, label]) => `${label}: ${isNum(k) ? fmtNum(l[k]) : l[k]}`).join(" · ")}
              {actual && l.actualQty !== null && <b className="ml-1 text-slate-800">· SL thực hiện {fmtNum(l.actualQty)}</b>}
            </p>
          )}
          {l.note && <p className="mt-1 text-sm text-slate-600">{l.note}</p>}
          {l.managerNote && <p className="mt-1 text-xs text-violet-700">QL: {l.managerNote}</p>}
        </div>
      ))}
    </div>
  );
}

/* ------------------------------ báo thực hiện ------------------------------ */
function ReportForm({ plan, onDone, onCancel }) {
  const [lines, setLines] = useState(() => plan.lines.map((l) => ({
    lineId: l.lineId, seq: l.seq, title: l.itemCode || l.jobDesc, requiredPeople: l.requiredPeople,
    actualStart: l.actualStart || l.startTime, actualEnd: l.actualEnd || l.endTime,
    actualPeople: l.actualPeople ?? l.requiredPeople, actualQty: l.actualQty ?? "",
    workers: l.workers.map((w) => ({ workerId: w.workerId, fullName: w.fullName, attended: w.attended !== false, actualHours: w.actualHours ?? "" })),
  })));
  const [busy, setBusy] = useState(false);
  const set = (i, patch) => setLines((xs) => xs.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const setW = (i, j, patch) => set(i, { workers: lines[i].workers.map((w, k) => (k === j ? { ...w, ...patch } : w)) });
  const submit = async () => {
    setBusy(true);
    try {
      await hrApi.act(plan.planId, "report", {
        lines: lines.map((l) => ({ lineId: l.lineId, actualStart: l.actualStart, actualEnd: l.actualEnd, actualPeople: l.workers.length ? undefined : l.actualPeople, actualQty: l.actualQty })),
        workers: lines.flatMap((l) => l.workers.map((w) => ({ workerId: w.workerId, attended: w.attended, actualHours: w.actualHours === "" ? null : w.actualHours }))),
      });
      toast.success("Đã báo thực hiện — chờ quản lý xác nhận");
      onDone();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 rounded-xl border-2 border-blue-200 bg-blue-50/40 p-3" data-report-form>
      <div className="flex items-center gap-2">
        <Timer className="h-5 w-5 text-blue-700" />
        <h3 className="flex-1 font-semibold text-slate-900">Báo thực hiện</h3>
        <button type="button" onClick={onCancel} className="rounded p-1 text-slate-500 hover:bg-white" aria-label="Đóng"><X className="h-5 w-5" /></button>
      </div>
      <p className="text-xs text-slate-600">Điền giờ thực tế, bỏ chọn người vắng, nhập SL thực hiện. Người làm ít giờ hơn: ghi số giờ riêng (để trống = theo giờ của dòng).</p>
      {lines.map((l, i) => {
        const h = hoursBetween(l.actualStart, l.actualEnd);
        return (
          <div key={l.lineId} className="space-y-2 rounded-lg border border-slate-200 bg-white p-3" data-report-line={l.seq}>
            <p className="text-sm font-semibold text-slate-800">{l.seq}. {l.title}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <label className="text-xs text-slate-500">Bắt đầu thật<input type="time" className={cn(inputCls, "mt-0.5")} value={l.actualStart || ""} onChange={(e) => set(i, { actualStart: e.target.value })} data-f="actualStart" /></label>
              <label className="text-xs text-slate-500">Kết thúc thật<input type="time" className={cn(inputCls, "mt-0.5")} value={l.actualEnd || ""} onChange={(e) => set(i, { actualEnd: e.target.value })} data-f="actualEnd" /></label>
              <label className="text-xs text-slate-500">SL thực hiện<input inputMode="numeric" className={cn(inputCls, "mt-0.5")} value={l.actualQty} onChange={(e) => set(i, { actualQty: e.target.value })} data-f="actualQty" /></label>
              {!l.workers.length && (
                <label className="text-xs text-slate-500">Số người có mặt<input inputMode="numeric" className={cn(inputCls, "mt-0.5")} value={l.actualPeople} onChange={(e) => set(i, { actualPeople: e.target.value.replace(/\D/g, "") })} data-f="actualPeople" /></label>
              )}
            </div>
            <p className="text-xs text-slate-500">= {h ? `${fmtNum(h)} giờ` : "?"}{!l.workers.length && ` · kế hoạch ${l.requiredPeople} người`}</p>
            {l.workers.length > 0 && (
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">
                {l.workers.map((w, j) => (
                  <div key={w.workerId} className="flex items-center gap-2 px-2 py-1.5" data-report-worker={w.fullName}>
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={w.attended} onChange={(e) => setW(i, j, { attended: e.target.checked })} className="h-4 w-4 accent-blue-700" />
                      <span className={cn("truncate text-sm", !w.attended && "text-slate-400 line-through")}>{w.fullName}</span>
                    </label>
                    {w.attended
                      ? <input inputMode="decimal" placeholder={h ? fmtNum(h) : "giờ"} value={w.actualHours} onChange={(e) => setW(i, j, { actualHours: e.target.value.replace(",", ".") })}
                        className="w-16 rounded-md border border-slate-200 px-2 py-1 text-right text-sm tabular-nums" aria-label={`Số giờ của ${w.fullName}`} />
                      : <span className="w-16 text-right text-xs text-red-600">vắng</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>Huỷ</Button>
        <Button icon={Send} loading={busy} onClick={submit} data-report-submit>Gửi báo thực hiện</Button>
      </div>
    </div>
  );
}

/* ------------------------------ xác nhận của quản lý ------------------------------ */
function ConfirmBox({ plan, can, onDone, onAsk }) {
  const [notes, setNotes] = useState(() => Object.fromEntries(plan.lines.map((l) => [l.lineId, l.managerNote || ""])));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try { await hrApi.act(plan.planId, "confirm", { note, lineNotes: notes }); toast.success("Đã xác nhận kết quả tăng ca"); onDone(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-3 rounded-xl border-2 border-violet-200 bg-violet-50/50 p-3" data-confirm-box>
      <div>
        <h3 className="font-semibold text-violet-900">Xác nhận kết quả tăng ca</h3>
        <p className="text-sm text-violet-800">{plan.reportedByName} đã báo thực hiện {fmtWhen(plan.reportedAt)} — {plan.actualPeople} người · {fmtNum(plan.actualHours)} giờ công{plan.actualQty !== null ? ` · SL ${fmtNum(plan.actualQty)}` : ""}.</p>
      </div>
      <div className="space-y-1.5">
        {plan.lines.map((l) => (
          <label key={l.lineId} className="flex items-center gap-2 text-sm">
            <span className="w-40 shrink-0 truncate text-slate-700 sm:w-56">{l.seq}. {l.itemCode || l.jobDesc}</span>
            <input value={notes[l.lineId]} onChange={(e) => setNotes({ ...notes, [l.lineId]: e.target.value })} placeholder="Xác nhận của QL (tuỳ chọn)" className={cn(inputCls, "py-1.5")} data-line-note={l.seq} />
          </label>
        ))}
      </div>
      <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Ghi chú chung (tuỳ chọn)" className={inputCls} />
      <div className="flex flex-wrap justify-end gap-2">
        {can.includes("unconfirm") && <Button variant="secondary" icon={Undo2} onClick={onAsk}>Yêu cầu báo lại</Button>}
        <Button icon={CheckCheck} loading={busy} onClick={go} data-confirm>Xác nhận</Button>
      </div>
    </div>
  );
}

/* ------------------------------ bình luận + lịch sử ------------------------------ */
function Activity({ plan, onChanged }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { await hrApi.act(plan.planId, "comment", { note: text.trim() }); setText(""); onChanged(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <section className="rounded-xl border border-slate-200 bg-white">
      <h3 className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm font-semibold text-slate-700"><MessageSquare className="h-4 w-4" /> Trao đổi & lịch sử</h3>
      <ul className="max-h-[420px] space-y-3 overflow-y-auto px-4 py-3" data-events>
        {plan.events.map((e) => (
          <li key={e.eventId} className="flex gap-2.5">
            <Avatar name={e.fullName || "?"} src={e.avatar} size={26} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-slate-700"><b className="text-slate-900">{e.fullName}</b> {e.kind === "comment" ? "" : EVENT_TEXT[e.kind] || e.kind}{e.stepName ? ` (${e.stepName})` : ""}
                <span className="ml-1.5 text-[11px] text-slate-400">{fmtWhen(e.createdAt)}</span></p>
              {e.body && <p className={cn("mt-0.5 whitespace-pre-wrap break-words text-sm", e.kind === "comment" ? "rounded-lg bg-slate-50 px-2.5 py-1.5 text-slate-800" : "italic text-slate-500")}>{e.body}</p>}
            </div>
          </li>
        ))}
      </ul>
      <div className="flex gap-2 border-t border-slate-100 p-3">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          placeholder="Viết bình luận…" className={inputCls} data-comment-input />
        <Button icon={Send} loading={busy} onClick={send} aria-label="Gửi bình luận">Gửi</Button>
      </div>
    </section>
  );
}

/* ================================== TRANG ================================== */
export default function PlanDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useHr((s) => s.boot?.me);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null); // 'reject' | 'return' | 'cancel' | 'unconfirm'
  const [reporting, setReporting] = useState(false);
  const [busy, setBusy] = useState(null);
  const [apprNote, setApprNote] = useState("");

  const load = useCallback(async (quiet) => {
    try {
      const p = await hrApi.plan(id, quiet ? { silent: true } : undefined);
      setPlan(p);
      setError(null);
    } catch (e) { setError(errorMessage(e)); }
  }, [id]);
  useEffect(() => { setPlan(null); setReporting(false); load(); }, [load]);

  const after = async () => { setDialog(null); setReporting(false); setApprNote(""); refreshCounts(); await load(true); };
  const run = async (action, body, msg) => {
    setBusy(action);
    try { await hrApi.act(plan.planId, action, body); toast.success(msg); await after(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };
  const remove = async () => {
    if (!(await confirmDialog({ title: "Xoá phiếu tăng ca", message: `Xoá phiếu ${planCode(plan.planId)}? Phiếu sẽ không còn trong danh sách và tổng hợp.`, confirmText: "Xoá", danger: true }))) return;
    setBusy("delete");
    try { await hrApi.act(plan.planId, "delete", {}); toast.success("Đã xoá phiếu"); refreshCounts(); navigate(R.hrm, { replace: true }); } catch (e) { toast.error(errorMessage(e)); setBusy(null); }
  };

  if (error) return <Page><ErrorBox message={error} onRetry={() => load()} /><Link to={R.hrm} className="mt-3 inline-block text-sm text-blue-700 hover:underline">← Danh sách phiếu</Link></Page>;
  if (!plan) return <Page wide><div className="space-y-3"><Skeleton className="h-8 w-1/2" /><Skeleton className="h-24 w-full" /><Skeleton className="h-48 w-full" /></div></Page>;

  const can = plan.actions || [];
  const myStep = plan.approvals.find((a) => a.status === "pending" && a.userId === me?.userId);
  const actual = ACTUAL.includes(plan.status);
  const lastBad = [...plan.approvals].reverse().find((a) => a.status === "returned" || a.status === "rejected");
  const tooEarly = plan.status === "approved" && plan.workDate > todayYmd();
  const dlg = {
    reject: { title: "Từ chối phiếu tăng ca", label: "Lý do từ chối", confirmText: "Từ chối", danger: true, msg: "Đã từ chối phiếu" },
    return: { title: "Trả lại để sửa", label: "Cần sửa gì?", confirmText: "Trả lại", msg: "Đã trả lại cho người lập" },
    cancel: { title: "Huỷ phiếu tăng ca", label: "Lý do huỷ", confirmText: "Huỷ phiếu", danger: true, msg: "Đã huỷ phiếu" },
    unconfirm: { title: plan.status === "confirmed" ? "Mở lại để báo lại" : "Yêu cầu báo lại", label: "Cần báo lại gì?", confirmText: "Gửi yêu cầu", msg: "Đã yêu cầu báo lại" },
  }[dialog];

  return (
    <Page wide>
      {/* đầu trang */}
      <div className="mb-3 flex flex-wrap items-start gap-2">
        <button type="button" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate(R.hrm))} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Quay lại"><ArrowLeft className="h-5 w-5" /></button>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-500"><span className="font-semibold tabular-nums text-slate-700">{planCode(plan.planId)}</span><StatusChip status={plan.status} /></p>
          <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Tăng ca {fmtDay(plan.workDate)}</h1>
          <p className="text-sm text-slate-600">
            <b>{[plan.teamName, plan.departmentName].filter(Boolean).join(" · ")}</b> · Lập bởi {plan.creatorName} · {fmtFull(plan.submittedAt)}
            {plan.editCount > 0 && <span className="text-slate-400"> · đã sửa {plan.editCount} lần</span>}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button variant="secondary" size="sm" icon={Printer} onClick={() => printHtml(planPrintHtml(plan))} data-print>In</Button>
          <Button variant="secondary" size="sm" icon={FileSpreadsheet} onClick={() => exportPlanExcel(plan).catch((e) => toast.error(e.message))} data-excel>Excel</Button>
          <Button variant="secondary" size="sm" icon={Copy} onClick={() => navigate(`${R.hrOtNew}?copy=${plan.planId}`)}>Chép phiếu</Button>
          {can.includes("edit") && <Button variant="secondary" size="sm" icon={Pencil} onClick={() => navigate(`${R.hrOtEdit}/${plan.planId}`)} data-edit>Sửa</Button>}
          {can.includes("cancel") && <Button variant="secondary" size="sm" icon={Ban} onClick={() => setDialog("cancel")} data-cancel>Huỷ phiếu</Button>}
          {can.includes("delete") && <Button variant="secondary" size="sm" icon={Trash2} loading={busy === "delete"} onClick={remove} data-delete>Xoá</Button>}
        </div>
      </div>

      {/* số liệu */}
      <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4" data-figures>
        {[
          ["Số dòng", plan.lineCount],
          ["Người tăng ca", actual ? `${plan.actualPeople} / ${plan.plannedPeople}` : plan.plannedPeople],
          ["Giờ công", actual ? `${fmtNum(plan.actualHours)} / ${fmtNum(plan.plannedHours)}` : fmtNum(plan.plannedHours)],
          ["SL thực hiện", actual && plan.actualQty !== null ? fmtNum(plan.actualQty) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white px-3 py-2">
            <p className="text-xs text-slate-500">{k}{actual && (k === "Người tăng ca" || k === "Giờ công") ? " (thực tế / KH)" : ""}</p>
            <p className="text-lg font-bold tabular-nums text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      {/* tiến trình */}
      <div className="mb-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4"><Flow plan={plan} /></div>

      {/* việc cần làm tiếp */}
      <div className="mb-3 space-y-3">
        {myStep && can.includes("approve") && (
          <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-3" data-approve-box>
            <p className="font-semibold text-amber-900">Phiếu đang chờ bạn duyệt ({myStep.stepName})</p>
            <input value={apprNote} onChange={(e) => setApprNote(e.target.value)} placeholder="Ý kiến (tuỳ chọn)" className={cn(inputCls, "mt-2")} data-approve-note />
            <div className="mt-2 flex flex-wrap gap-2">
              <Button icon={Check} loading={busy === "approve"} onClick={() => run("approve", { note: apprNote }, "Đã duyệt phiếu")} data-approve>Duyệt</Button>
              <Button variant="secondary" icon={RotateCcw} onClick={() => setDialog("return")} data-return>Trả lại sửa</Button>
              <Button variant="danger" icon={X} onClick={() => setDialog("reject")} data-reject>Từ chối</Button>
            </div>
          </div>
        )}
        {plan.status === "returned" && (
          <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-900">
            Bị trả lại{lastBad ? ` bởi ${lastBad.fullName}: "${lastBad.note}"` : ""}.
            {can.includes("edit") && <> <Link to={`${R.hrOtEdit}/${plan.planId}`} className="font-semibold underline">Sửa và gửi lại</Link></>}
          </div>
        )}
        {plan.status === "rejected" && lastBad && <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">Bị từ chối bởi {lastBad.fullName}: "{lastBad.note}"</div>}
        {can.includes("report") && !reporting && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border-2 border-blue-200 bg-blue-50 p-3">
            <p className="flex-1 text-sm text-blue-900">{plan.status === "reported" ? "Đã báo thực hiện — có thể báo lại nếu cần sửa." : "Đã tăng ca xong? Báo giờ thật, người có mặt và SL thực hiện."}</p>
            <Button icon={Timer} onClick={() => setReporting(true)} data-report-open>{plan.status === "reported" ? "Báo lại" : "Báo thực hiện"}</Button>
          </div>
        )}
        {tooEarly && (Number(plan.createdBy) === me?.userId) && <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">Phiếu đã duyệt. Từ ngày {fmtDay(plan.workDate, false)} bạn sẽ báo thực hiện được.</p>}
        {reporting && <ReportForm plan={plan} onDone={after} onCancel={() => setReporting(false)} />}
        {can.includes("confirm") && !reporting && <ConfirmBox plan={plan} can={can} onDone={after} onAsk={() => setDialog("unconfirm")} />}
        {plan.status === "confirmed" && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
            <p className="flex-1">Hoàn tất — {plan.confirmedByName} xác nhận {fmtWhen(plan.confirmedAt)}{plan.confirmNote ? `: "${plan.confirmNote}"` : ""}.</p>
            {can.includes("unconfirm") && <Button variant="secondary" size="sm" icon={Undo2} onClick={() => setDialog("unconfirm")}>Mở lại để báo lại</Button>}
          </div>
        )}
      </div>

      {plan.note && <p className="mb-3 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700"><b>Ghi chú:</b> {plan.note}</p>}

      <h2 className="mb-2 text-sm font-semibold text-slate-700">Nội dung tăng ca</h2>
      <div className="mb-4"><LinesView plan={plan} /></div>

      <Activity plan={plan} onChanged={() => load(true)} />

      <NoteDialog open={!!dialog} title={dlg?.title} label={dlg?.label} required confirmText={dlg?.confirmText} danger={dlg?.danger}
        onClose={() => setDialog(null)} onSubmit={(note) => run(dialog, { note }, dlg.msg)} />
    </Page>
  );
}
