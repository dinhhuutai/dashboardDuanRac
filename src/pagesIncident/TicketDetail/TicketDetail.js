// Chi tiết sự cố — trên cùng là sự cố (loại, thiết bị, mô tả, ảnh), tiến trình 4 bước như "Theo dõi xử lý",
// đúng 1 khung "việc cần làm tiếp" theo vai trò + trạng thái, rồi kết quả xử lý và lịch sử + bình luận.
//   Người xử lý: Nhận xử lý · Giao cho… · Tạm dừng (lý do) / Tiếp tục · Xử lý xong (kết quả + ảnh) · Đóng · Huỷ · Mở lại · Sửa
//   Người báo:   Xác nhận đã xong / Chưa xong – mở lại · rút lại khi chưa ai nhận · bình luận
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft, CheckCircle2, Circle, CirclePause, CirclePlay, Hand, MapPin, MessageSquare, Pencil, Phone, RotateCcw, Send, UserPlus, XCircle,
} from "lucide-react";
import config from "~/config";
import { Button, ErrorBox, Modal, Skeleton, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { AttachmentPicker, FileGallery, UploadList, filesFromPaste, useAttachments } from "~/pagesRequest/shared/Attachments";
import { UPLOAD_ENDPOINT, errorMessage, scApi, silent } from "../shared/api";
import { refreshCounts, useSc } from "../shared/store";
import { EVENT_TEXT, IMPACT, SOURCE, fmtDuration, fmtWhen, nowVn, ticketCode } from "../shared/meta";
import { Avatar, CategoryIcon, Page, PriorityBadge, SlaBadge, StatusChip } from "../shared/components";

const R = config.routes;

/** Ô chữ + ảnh + nút gửi (xử lý xong, tạm dừng, mở lại, huỷ, bình luận) */
function NoteBox({ placeholder, label, icon, onSubmit, onCancel, variant = "primary", withFiles, required = true, autoFocus }) {
  const files = useSc((s) => s.boot?.files);
  const att = useAttachments([], { endpoint: UPLOAD_ENDPOINT, config: files });
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (required && !body.trim() && !att.done.length) return toast.error(placeholder);
    if (att.uploading) return toast.error("Đợi ảnh tải lên xong");
    setBusy(true);
    try { await onSubmit({ body: body.trim(), attachments: att.done }); setBody(""); att.clear(); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-2">
      <textarea value={body} onChange={(e) => setBody(e.target.value)} autoFocus={autoFocus} rows={2} placeholder={placeholder}
        onPaste={withFiles ? (e) => { const fs = filesFromPaste(e); if (fs.length) { e.preventDefault(); att.addFiles(fs); } } : undefined}
        className={cn(inputCls, "resize-y text-[15px]")} data-note />
      {withFiles && <UploadList att={att} />}
      <div className="flex items-center gap-2">
        {withFiles && <AttachmentPicker att={att} compact accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx" />}
        <span className="flex-1" />
        {onCancel && <Button variant="secondary" onClick={onCancel} disabled={busy}>Huỷ</Button>}
        <Button onClick={send} loading={busy} icon={icon} variant={variant} data-send>{label}</Button>
      </div>
    </div>
  );
}

/** Giao sự cố: chọn nhóm + người trong nhóm (hoặc để nhóm tự nhận) */
function AssignDialog({ t, onClose, act }) {
  const teams = useSc((s) => s.boot?.teams || []).filter((x) => x.isActive || x.teamId === t.teamId);
  const me = useSc((s) => s.boot?.me);
  const [teamId, setTeamId] = useState(t.teamId ? String(t.teamId) : "");
  const [assigneeId, setAssigneeId] = useState(t.assigneeId ? String(t.assigneeId) : "");
  const [busy, setBusy] = useState(false);
  const team = teams.find((x) => String(x.teamId) === teamId);
  const people = team?.members || [];
  const go = async () => {
    setBusy(true);
    try {
      await act("assign", { teamId: teamId ? Number(teamId) : null, assigneeId: assigneeId ? Number(assigneeId) : null }, assigneeId ? "Đã giao sự cố" : "Đã chuyển nhóm");
      onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={busy ? undefined : onClose} title="Giao sự cố"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button><Button onClick={go} loading={busy} data-assign-save>Giao</Button></>}>
      <div className="space-y-3">
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-slate-700">Nhóm xử lý</span>
          <select className={inputCls} value={teamId} onChange={(e) => { setTeamId(e.target.value); setAssigneeId(""); }} data-assign-team>
            <option value="">— Chưa có nhóm —</option>
            {teams.map((x) => <option key={x.teamId} value={x.teamId}>{x.name}</option>)}
          </select>
        </label>
        <div>
          <span className="mb-1 block text-sm font-medium text-slate-700">Người xử lý</span>
          <div className="max-h-72 space-y-1 overflow-y-auto" data-assign-people>
            <label className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-2 hover:bg-slate-50">
              <input type="radio" name="assignee" checked={!assigneeId} onChange={() => setAssigneeId("")} />
              <span className="text-sm text-slate-600">Chưa chọn — để nhóm tự nhận</span>
            </label>
            {[...people, ...(people.some((m) => m.userId === me.userId) ? [] : [{ userId: me.userId, name: `${me.fullName || "Tôi"}`, self: true }])].map((m) => (
              <label key={m.userId} className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-slate-50">
                <input type="radio" name="assignee" checked={assigneeId === String(m.userId)} onChange={() => setAssigneeId(String(m.userId))} />
                <Avatar name={m.name} src={m.avatar} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{m.name}{m.userId === me.userId ? " (tôi)" : ""}</span>
                {m.isLead && <span className="text-xs text-slate-400">Trưởng nhóm</span>}
              </label>
            ))}
          </div>
          {team && !people.length && <p className="mt-1 text-xs text-amber-700">Nhóm chưa có thành viên — admin thêm ở Cài đặt.</p>}
        </div>
      </div>
    </Modal>
  );
}

/** Đúng 1 việc cần làm tiếp — không có việc gì thì không hiện */
function NextStep({ t, act, onAssign }) {
  const [mode, setMode] = useState(null);
  const [busy, setBusy] = useState(null);
  const a = new Set(t.actions);
  const box = "rounded-xl border border-blue-200 bg-white p-3 sm:p-4";
  const quick = async (action, okText) => {
    setBusy(action);
    try { await act(action, {}, okText); } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(null); }
  };

  if (mode === "resolve") {
    return (
      <section className={box} data-next-step="resolve">
        <p className="mb-2 text-sm font-semibold text-slate-800">Kết quả xử lý</p>
        <NoteBox autoFocus withFiles placeholder="Đã làm gì, nguyên nhân là gì" label="Xử lý xong" icon={CheckCircle2} onCancel={() => setMode(null)}
          onSubmit={(x) => act("resolve", x, t.reporterId && !t.isReporter ? "Đã xử lý xong — chờ người báo xác nhận" : "Đã hoàn tất sự cố")} />
      </section>
    );
  }
  if (mode === "pause") {
    return (
      <section className={box} data-next-step="pause">
        <NoteBox autoFocus placeholder="Lý do tạm dừng (vd: chờ linh kiện, chờ nhà cung cấp)" label="Tạm dừng" icon={CirclePause} onCancel={() => setMode(null)}
          onSubmit={(x) => act("pause", x, "Đã tạm dừng")} />
      </section>
    );
  }
  if (mode === "reopen") {
    return (
      <section className={box} data-next-step="reopen">
        <NoteBox autoFocus withFiles placeholder="Vẫn còn lỗi gì?" label="Mở lại" icon={RotateCcw} variant="danger" onCancel={() => setMode(null)}
          onSubmit={(x) => act("reopen", x, "Đã mở lại sự cố")} />
      </section>
    );
  }

  // người báo: xác nhận
  if (t.status === "resolved" && t.isReporter && a.has("close")) {
    return (
      <section className="rounded-xl border border-violet-200 bg-violet-50 p-3 sm:p-4" data-next-step="confirm">
        <p className="mb-2 text-sm text-violet-900"><b>{t.assigneeName || "Người xử lý"}</b> báo đã xử lý xong. Bạn kiểm tra lại giúp nhé:</p>
        <div className="grid grid-cols-2 gap-2">
          <Button icon={CheckCircle2} loading={busy === "close"} className="h-11 bg-emerald-600 hover:bg-emerald-700" onClick={() => quick("close", "Đã xác nhận — cảm ơn bạn")}>Đã xong</Button>
          <Button variant="secondary" icon={RotateCcw} className="h-11" onClick={() => setMode("reopen")}>Chưa xong</Button>
        </div>
      </section>
    );
  }
  if (t.status === "resolved" && a.has("close")) {
    return (
      <section className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5 text-sm text-violet-900 sm:px-4" data-next-step="wait-confirm">
        <span className="flex-1">Đang chờ <b>{t.reporterName}</b> xác nhận.</span>
        <Button size="sm" variant="secondary" loading={busy === "close"} onClick={() => quick("close", "Đã đóng sự cố")}>Đóng không chờ</Button>
      </section>
    );
  }
  if (a.has("accept")) {
    return (
      <section className={box} data-next-step="accept">
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button icon={Hand} loading={busy === "accept"} className="col-span-2 h-11 text-base sm:flex-1" onClick={() => quick("accept", "Đã nhận xử lý")}>Nhận xử lý</Button>
          <Button variant="secondary" icon={UserPlus} className="h-11" onClick={onAssign}>Giao cho…</Button>
          <Button variant="secondary" icon={CheckCircle2} className="h-11" onClick={() => setMode("resolve")}>Xong luôn</Button>
        </div>
      </section>
    );
  }
  if (a.has("resolve")) {
    return (
      <section className={box} data-next-step="doing">
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Button icon={CheckCircle2} className="col-span-2 h-11 bg-emerald-600 text-base hover:bg-emerald-700 sm:flex-1" onClick={() => setMode("resolve")}>Xử lý xong</Button>
          {a.has("resume")
            ? <Button variant="secondary" icon={CirclePlay} loading={busy === "resume"} className="h-11" onClick={() => quick("resume", "Đã tiếp tục xử lý")}>Tiếp tục</Button>
            : <Button variant="secondary" icon={CirclePause} className="h-11" onClick={() => setMode("pause")}>Tạm dừng</Button>}
          <Button variant="secondary" icon={UserPlus} className="h-11" onClick={onAssign}>Giao lại</Button>
        </div>
      </section>
    );
  }
  return null;
}

/** Tiến trình 4 bước: Tiếp nhận → Đang xử lý → Chờ xác nhận → Hoàn tất */
function Progress({ t }) {
  const cancelled = t.status === "cancelled";
  const steps = [
    { label: "Tiếp nhận", at: t.reportedAt, sub: t.reporterName },
    { label: t.status === "paused" ? "Tạm dừng" : "Đang xử lý", at: t.acceptedAt, sub: t.assigneeName, warn: t.status === "paused" },
    { label: "Chờ xác nhận", at: t.resolvedAt, sub: t.resolvedAt ? `sau ${fmtDuration(t.reportedAt, t.resolvedAt)}` : null },
    { label: cancelled ? "Đã huỷ" : "Hoàn tất", at: t.closedAt, sub: null },
  ];
  const current = cancelled ? 3 : { new: 0, doing: 1, paused: 1, resolved: 2, closed: 3 }[t.status] ?? 0;
  return (
    <ol className="grid grid-cols-4 gap-1" data-progress>
      {steps.map((s, i) => {
        const done = !!s.at && (i < current || t.status === "closed" || (cancelled && i === 3));
        const now = i === current && !done;
        return (
          <li key={s.label} className="min-w-0">
            <div className="flex items-center">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                done ? (cancelled && i === 3 ? "bg-slate-400 text-white" : "bg-emerald-500 text-white") : now ? (s.warn ? "bg-amber-500 text-white" : "bg-blue-600 text-white") : "bg-slate-200 text-slate-400")}>
                {done ? <CheckCircle2 className="h-4 w-4" /> : <Circle className="h-2.5 w-2.5 fill-current" />}
              </span>
              {i < 3 && <span className={cn("ml-1 h-0.5 flex-1 rounded", i < current ? "bg-emerald-400" : "bg-slate-200")} />}
            </div>
            <p className={cn("mt-1 truncate text-xs font-medium", now ? (s.warn ? "text-amber-700" : "text-blue-700") : done ? "text-slate-800" : "text-slate-400")}>{s.label}</p>
            {s.at && <p className="truncate text-[11px] tabular-nums text-slate-500">{fmtWhen(s.at)}</p>}
            {s.sub && <p className="hidden truncate text-[11px] text-slate-400 sm:block">{s.sub}</p>}
          </li>
        );
      })}
    </ol>
  );
}

const Info = ({ label, children, className }) => (
  <div className={cn("min-w-0", className)}>
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 break-words text-sm text-slate-800">{children || <span className="text-slate-400">—</span>}</dd>
  </div>
);

function Timeline({ events }) {
  return (
    <ol className="space-y-3" data-timeline>
      {events.map((e) => (
        <li key={e.eventId} className="flex gap-3">
          <Avatar name={e.fullName || "?"} src={e.avatar} size={30} className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm text-slate-600">
              <b className="font-semibold text-slate-800">{e.fullName || "Hệ thống"}</b> {EVENT_TEXT[e.kind] || e.kind}
              {e.meta && <span className="text-slate-500"> · {e.meta}</span>}
              <span className="ml-1.5 whitespace-nowrap text-xs tabular-nums text-slate-400">{fmtWhen(e.createdAt)}</span>
            </p>
            {e.body && (
              <p className={cn("mt-1 whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-[15px] leading-relaxed",
                e.kind === "comment" ? "bg-slate-100 text-slate-800" : e.kind === "resolve" ? "bg-emerald-50 text-emerald-900" : ["reopen", "cancel"].includes(e.kind) ? "bg-rose-50 text-rose-900" : e.kind === "pause" ? "bg-amber-50 text-amber-900" : "bg-slate-50 text-slate-700")}>
                {e.body}
              </p>
            )}
            {e.files?.length > 0 && <div className="mt-1.5"><FileGallery files={e.files} size="sm" allowDownloadAll={false} /></div>}
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function TicketDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [t, setT] = useState(null);
  const [error, setError] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reopening, setReopening] = useState(false);
  const counts = useSc((s) => s.counts);

  const load = useCallback(async (quiet) => {
    try { setT(await scApi.ticket(id, quiet ? silent : undefined)); setError(null); } catch (e) { if (!quiet) setError(errorMessage(e)); }
  }, [id]);
  useEffect(() => {
    setT(null);
    load();
    scApi.readNotifications({ ticketId: Number(id) }).then(refreshCounts).catch(() => {});
  }, [id, load]);
  // quay lại tab / có thông báo mới → tải lại (người kia có thể vừa nhận / xử lý / xác nhận)
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === "visible") load(true); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [load]);
  useEffect(() => { if (t) load(true); }, [counts.lastNotificationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = useCallback(async (action, x, okText) => {
    await scApi.act(id, action, x);
    if (okText) toast.success(okText);
    await load(true);
    refreshCounts();
  }, [id, load]);

  if (error && !t) return <Page><ErrorBox message={error} onRetry={() => load()} /></Page>;
  if (!t) return <Page><Skeleton className="h-48 w-full rounded-xl" /><Skeleton className="mt-3 h-20 w-full rounded-xl" /><Skeleton className="mt-3 h-40 w-full rounded-xl" /></Page>;

  const a = new Set(t.actions);
  const showDesc = t.description && t.description.trim() !== t.title.trim();
  const reopenOnly = a.has("reopen") && t.status !== "resolved";

  return (
    <Page className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(R.incident))} aria-label="Quay lại" className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"><ArrowLeft className="h-5 w-5" /></button>
        <span className="flex-1 text-sm font-semibold tabular-nums text-slate-500">{ticketCode(t.ticketId)}</span>
        <div className="flex shrink-0 gap-1 text-slate-500">
          {a.has("edit") && <Link to={`${R.incidentEdit}/${t.ticketId}`} title="Sửa" aria-label="Sửa" className="rounded-lg p-2 hover:bg-slate-200"><Pencil className="h-4 w-4" /></Link>}
          {reopenOnly && <button type="button" onClick={() => setReopening(true)} title="Mở lại" aria-label="Mở lại" className="rounded-lg p-2 hover:bg-slate-200"><RotateCcw className="h-4 w-4" /></button>}
          {a.has("cancel") && <button type="button" onClick={() => setCancelling(true)} title={t.isReporter && !t.canHandle ? "Rút lại" : "Huỷ sự cố"} aria-label="Huỷ sự cố" className="rounded-lg p-2 hover:bg-slate-200"><XCircle className="h-4 w-4" /></button>}
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex items-start gap-3">
          <CategoryIcon icon={t.categoryIcon} color={t.categoryColor} size="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="text-xs text-slate-500">{t.categoryName}</span>
              <StatusChip status={t.status} />
              <PriorityBadge priority={t.priority} />
              <SlaBadge t={t} now={nowVn()} />
            </div>
            <h1 className="mt-1 whitespace-pre-wrap break-words text-lg font-semibold leading-snug text-slate-900 sm:text-xl">{t.title}</h1>
            {(t.assetId || t.location) && (
              <p className="mt-1 flex flex-wrap items-center gap-x-1 text-sm text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-slate-400" />
                {t.assetId && <Link to={`${R.incidentAssets}/${t.assetId}`} className="font-medium text-blue-700 hover:underline">{t.assetCode} · {t.assetName}</Link>}
                {t.assetId && (t.location || t.assetLocation) && <span className="text-slate-300">·</span>}
                <span>{t.location || t.assetLocation}</span>
              </p>
            )}
          </div>
        </div>
        {showDesc && <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800">{t.description}</p>}
        {t.files.length > 0 && <div className="mt-3"><FileGallery files={t.files} size="sm" /></div>}
        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4">
          <Info label="Người báo">
            {t.reporterName}
            {t.source !== "web" && <span className="block text-xs text-slate-500">qua {SOURCE[t.source]}{t.createdByName && t.createdBy !== t.reporterId ? ` · ${t.createdByName} ghi` : ""}</span>}
            {(t.reporterContact || t.reporterPhone) && (
              <a href={`tel:${(t.reporterPhone || t.reporterContact || "").replace(/[^\d+]/g, "")}`} className="mt-0.5 flex items-center gap-1 text-xs text-blue-700">
                <Phone className="h-3 w-3" />{t.reporterContact || t.reporterPhone}
              </a>
            )}
          </Info>
          <Info label="Thời gian báo">{fmtWhen(t.reportedAt)}</Info>
          <Info label="Ảnh hưởng"><span className={t.impact === "stop" ? "font-semibold text-red-600" : ""}>{IMPACT[t.impact]?.label}</span></Info>
          <Info label="Hạn xử lý">{fmtWhen(t.dueAt)}</Info>
          <Info label="Nhóm xử lý">{t.teamName}</Info>
          <Info label="Người xử lý">{t.assigneeName}</Info>
          <Info label="Phản hồi sau">{t.acceptedAt ? fmtDuration(t.reportedAt, t.acceptedAt) : null}</Info>
          <Info label="Thời gian xử lý">{t.resolvedAt ? fmtDuration(t.reportedAt, t.resolvedAt) : null}</Info>
        </dl>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4"><Progress t={t} /></section>

      <NextStep key={t.status} t={t} act={act} onAssign={() => setAssigning(true)} />

      {t.resolution && ["resolved", "closed"].includes(t.status) && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4" data-resolution>
          <h2 className="text-xs font-medium text-emerald-800">Kết quả xử lý · {t.assigneeName} · {fmtWhen(t.resolvedAt)}</h2>
          <p className="mt-1.5 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-800">{t.resolution}</p>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800"><MessageSquare className="h-4 w-4 text-slate-400" /> Lịch sử & trao đổi</h2>
        <Timeline events={t.events} />
        {a.has("comment") && (
          <div className="mt-4 border-t border-slate-100 pt-3">
            <NoteBox withFiles placeholder="Viết bình luận / hỏi thêm" label="Gửi" icon={Send} onSubmit={(x) => act("comment", x)} />
          </div>
        )}
      </section>

      {assigning && <AssignDialog t={t} onClose={() => setAssigning(false)} act={act} />}
      {cancelling && (
        <Modal open onClose={() => setCancelling(false)} title={t.isReporter && !t.canHandle ? "Rút lại sự cố" : "Huỷ sự cố"}>
          <p className="mb-2 text-sm text-slate-600">{t.title}</p>
          <NoteBox autoFocus placeholder="Lý do (vd: trùng sự cố, đã tự khắc phục)" label="Huỷ sự cố" icon={XCircle} variant="danger" onCancel={() => setCancelling(false)}
            onSubmit={async (x) => { await act("cancel", x, "Đã huỷ sự cố"); setCancelling(false); }} />
        </Modal>
      )}
      {reopening && (
        <Modal open onClose={() => setReopening(false)} title="Mở lại sự cố">
          <NoteBox autoFocus withFiles placeholder="Vẫn còn lỗi gì?" label="Mở lại" icon={RotateCcw} onCancel={() => setReopening(false)}
            onSubmit={async (x) => { await act("reopen", x, "Đã mở lại sự cố"); setReopening(false); }} />
        </Modal>
      )}
    </Page>
  );
}
