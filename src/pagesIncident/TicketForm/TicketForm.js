// Báo sự cố / ghi hộ / sửa sự cố.
//   Nhân viên (điện thoại là chính): chọn loại (nút to) → thiết bị (quét QR là điền sẵn) / vị trí → mô tả → chụp ảnh → mức ảnh hưởng → Gửi.
//   Người xử lý: thêm phần "Ghi hộ & xử lý" — người báo (chính mình / người có tài khoản / ghi tên), nguồn (Zalo, điện thoại…),
//   lúc báo, tình trạng (chưa làm / đang làm / đã xong + kết quả), nhóm, người xử lý, ưu tiên.
//   /incident/edit/:id — người xử lý sửa thông tin (không đổi trạng thái — dùng nút trên trang chi tiết).
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, CheckCircle2, ChevronDown, Send, UserRound } from "lucide-react";
import config from "~/config";
import { Button, ErrorBox, Field, Skeleton, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { AttachmentPicker, filesFromPaste, useAttachments } from "~/pagesRequest/shared/Attachments";
import { UPLOAD_ENDPOINT, errorMessage, scApi } from "../shared/api";
import { refreshCounts, useSc } from "../shared/store";
import { IMPACT, IMPACT_ORDER, INITIAL, PRIORITY, PRIORITY_ORDER, SOURCE, nowVn, ticketCode, toLocalInput } from "../shared/meta";
import { iconOf } from "../shared/icons";
import { Page, PersonChip, PersonPicker } from "../shared/components";
import AssetPicker, { forgetAssets } from "../shared/AssetPicker";

const R = config.routes;
const IMPACT_PRIORITY = { stop: "urgent", many: "high", dept: "normal", one: "normal" }; // = rules.IMPACT_PRIORITY

function Section({ title, hint, children, className }) {
  return (
    <section className={cn("rounded-xl border border-slate-200 bg-white p-3 sm:p-4", className)}>
      {title && <h2 className="text-sm font-semibold text-slate-800">{title}</h2>}
      {hint && <p className="mt-0.5 text-xs text-slate-500">{hint}</p>}
      <div className={cn(title && "mt-2.5")}>{children}</div>
    </section>
  );
}

/** Nút chọn dạng thẻ (loại sự cố, mức ảnh hưởng, tình trạng) */
function Choice({ active, onClick, children, className, tone = "blue", ...rest }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active} {...rest}
      className={cn("rounded-xl border px-3 py-2.5 text-left text-sm transition active:scale-[0.98]",
        active ? (tone === "red" ? "border-red-500 bg-red-50 text-red-800 ring-1 ring-red-500" : "border-blue-600 bg-blue-50 text-blue-800 ring-1 ring-blue-600")
          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300", className)}>
      {children}
    </button>
  );
}

export default function TicketForm() {
  const { id } = useParams();
  const editing = !!id;
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const boot = useSc((s) => s.boot);
  const me = boot.me;
  const handler = me.isHandler;
  const categories = useMemo(() => boot.categories.filter((c) => c.isActive), [boot.categories]);
  const teams = useMemo(() => boot.teams.filter((t) => t.isActive), [boot.teams]);
  const att = useAttachments([], { endpoint: UPLOAD_ENDPOINT, config: boot.files });

  const [loaded, setLoaded] = useState(!editing);
  const [loadError, setLoadError] = useState(null);
  const [orig, setOrig] = useState(null);
  const [keep, setKeep] = useState([]);
  const [busy, setBusy] = useState(false);
  const [assetMsg, setAssetMsg] = useState(null);
  const [showMore, setShowMore] = useState(true);
  const [v, setV] = useState(() => ({
    categoryId: "", asset: null, location: "", description: "", impact: "one",
    // phần người xử lý
    reporterMode: "me", reporter: null, reporterName: "", reporterContact: "", source: "web",
    reportedAt: toLocalInput(nowVn()), initialStatus: "new", resolution: "", teamId: "", assigneeId: "", priority: "", priorityTouched: false,
  }));
  const set = (patch) => setV((x) => ({ ...x, ...patch }));

  // tem QR: /incident/new?asset=<mã> → điền sẵn thiết bị + loại
  const assetCode = params.get("asset");
  useEffect(() => {
    if (editing || !assetCode) return;
    scApi.assetByCode(assetCode)
      .then((a) => { set({ asset: a, categoryId: a.categoryId ? String(a.categoryId) : "" }); setAssetMsg(null); })
      .catch((e) => setAssetMsg(errorMessage(e)));
  }, [assetCode, editing]);

  // sửa: tải sự cố
  useEffect(() => {
    if (!editing) return;
    scApi.ticket(id).then((t) => {
      if (!t.actions.includes("edit")) { setLoadError("Bạn không sửa được sự cố này"); return; }
      setOrig(t);
      setKeep(t.files.map((f) => f.fileId));
      set({
        categoryId: t.categoryId ? String(t.categoryId) : "",
        asset: t.assetId ? { assetId: t.assetId, code: t.assetCode, name: t.assetName, location: t.assetLocation } : null,
        location: t.location || "", description: t.description || "", impact: t.impact,
        reporterMode: t.reporterId ? (t.reporterId === me.userId ? "me" : "user") : "name",
        reporter: t.reporterId && t.reporterId !== me.userId ? { id: t.reporterId, name: t.reporterName } : null,
        reporterName: t.reporterId ? "" : t.reporterName || "", reporterContact: t.reporterContact || "", source: t.source,
        reportedAt: toLocalInput(t.reportedAt), priority: t.priority, priorityTouched: true, resolution: t.resolution || "",
      });
      setLoaded(true);
    }).catch((e) => setLoadError(errorMessage(e)));
  }, [editing, id, me.userId]);

  const category = categories.find((c) => String(c.categoryId) === String(v.categoryId));
  // nhóm xử lý: người báo tự chọn hoặc để "Không rõ" — KHÔNG tự gắn; nhóm của thiết bị / loại sự cố chỉ là gợi ý bấm chọn
  const suggestTeam = teams.find((t) => t.teamId === (v.asset?.teamId || category?.defaultTeamId));
  const teamId = v.teamId || "";
  const team = teams.find((t) => String(t.teamId) === String(teamId));
  const members = useMemo(() => (team?.members || []).map((m) => ({ id: m.userId, name: m.name, avatar: m.avatar, dept: m.isLead ? "Trưởng nhóm" : "" })), [team]);
  const priority = v.priorityTouched ? v.priority : IMPACT_PRIORITY[v.impact];
  const onBehalf = v.reporterMode !== "me";

  const pickReporterMode = (mode) => set({ reporterMode: mode, source: mode === "me" ? "web" : v.source === "web" ? "zalo" : v.source });

  const submit = async () => {
    if (!v.categoryId) return toast.error("Chọn loại sự cố");
    if (!v.description.trim()) return toast.error("Mô tả sự cố");
    if (att.uploading) return toast.error("Đợi ảnh tải lên xong");
    if (handler && v.reporterMode === "user" && !v.reporter) return toast.error("Chọn người báo");
    if (handler && v.reporterMode === "name" && !v.reporterName.trim()) return toast.error("Ghi tên người báo");
    if (!editing && handler && v.initialStatus === "closed" && !v.resolution.trim()) return toast.error("Ghi kết quả xử lý");
    const body = {
      categoryId: Number(v.categoryId), assetId: v.asset?.assetId || null, location: v.location.trim(), description: v.description.trim(),
      impact: v.impact, attachments: att.done,
    };
    if (!editing) body.teamId = teamId ? Number(teamId) : null;
    if (handler) {
      Object.assign(body, {
        priority, source: v.source, reporterContact: v.reporterContact.trim(),
        reporterId: v.reporterMode === "me" ? me.userId : v.reporterMode === "user" ? v.reporter?.id : null,
        reporterName: v.reporterMode === "name" ? v.reporterName.trim() : undefined,
        reportedAt: v.reportedAt,
      });
      if (!editing) Object.assign(body, { initialStatus: v.initialStatus, resolution: v.resolution.trim(), assigneeId: v.assigneeId ? Number(v.assigneeId) : null });
    }
    setBusy(true);
    try {
      if (editing) {
        if (v.resolution !== (orig.resolution || "") && ["resolved", "closed"].includes(orig.status)) body.resolution = v.resolution;
        await scApi.updateTicket(id, { ...body, keepFileIds: keep });
        toast.success("Đã lưu");
        navigate(`${R.incidentView}/${id}`, { replace: true });
      } else {
        const r = await scApi.createTicket(body);
        toast.success(`Đã ${handler && onBehalf ? "ghi" : "gửi"} sự cố ${r.code}`);
        refreshCounts();
        forgetAssets(); // số sự cố đang mở của thiết bị đã đổi
        navigate(`${R.incidentView}/${r.ticketId}`, { replace: true });
      }
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  if (loadError) return <Page><ErrorBox message={loadError} /></Page>;
  if (!loaded) return <Page><Skeleton className="h-40 w-full rounded-xl" /><Skeleton className="mt-3 h-64 w-full rounded-xl" /></Page>;

  return (
    <Page className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(R.incident))} aria-label="Quay lại" className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"><ArrowLeft className="h-5 w-5" /></button>
        <h1 className="text-xl font-bold text-slate-900">{editing ? `Sửa sự cố ${ticketCode(id)}` : handler ? "Ghi / báo sự cố" : "Báo sự cố"}</h1>
      </div>
      {assetMsg && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Mã thiết bị "{assetCode}": {assetMsg}</p>}

      <Section title="Sự cố về gì?">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-field="category">
          {categories.map((c) => {
            const Icon = iconOf(c.icon);
            const on = String(c.categoryId) === String(v.categoryId);
            return (
              <Choice key={c.categoryId} active={on} onClick={() => set({ categoryId: String(c.categoryId) })} data-category={c.categoryId}
                className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: `${c.color || "#64748b"}1a`, color: c.color || "#64748b" }}>
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 font-medium leading-tight">{c.name}</span>
              </Choice>
            );
          })}
        </div>
      </Section>

      <Section title="Ở đâu?" hint="Chọn thiết bị (quét mã QR dán trên máy là tự điền) hoặc ghi vị trí">
        <div className="space-y-2">
          <AssetPicker value={v.asset} onChange={(a) => set({ asset: a, categoryId: a?.categoryId && !v.categoryId ? String(a.categoryId) : v.categoryId })} categoryId={v.categoryId} />
          <input className={inputCls} value={v.location} onChange={(e) => set({ location: e.target.value })} maxLength={200}
            placeholder="Vị trí: vd. Xưởng in tầng 2, chuyền 5, phòng Kế toán" data-field="location" />
        </div>
      </Section>

      <Section title="Mô tả sự cố" hint="Bị gì, từ lúc nào, đã thử làm gì">
        <textarea className={cn(inputCls, "min-h-[96px] resize-y text-[15px]")} rows={4} value={v.description} onChange={(e) => set({ description: e.target.value })}
          onPaste={(e) => { const fs = filesFromPaste(e); if (fs.length) { e.preventDefault(); att.addFiles(fs); } }}
          maxLength={8000} placeholder="vd: Máy in kẹt giấy liên tục, đã tắt mở lại vẫn bị" data-field="description" />
        {editing && orig?.files?.length > 0 && (
          <ul className="mt-2 space-y-1">
            {orig.files.map((f) => (
              <li key={f.fileId} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={keep.includes(f.fileId)} onChange={(e) => setKeep((k) => (e.target.checked ? [...k, f.fileId] : k.filter((x) => x !== f.fileId)))} />
                <span className={cn("truncate", !keep.includes(f.fileId) && "text-slate-400 line-through")}>{f.name}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2">
          <AttachmentPicker att={att} accept="image/*,video/*,.pdf" max={10} label="Chụp / chọn ảnh, video" hint="Ảnh lỗi trên màn hình, máy hỏng… (tối đa 10)" />
        </div>
      </Section>

      <Section title="Ảnh hưởng thế nào?">
        <div className="grid grid-cols-2 gap-2" data-field="impact">
          {IMPACT_ORDER.map((k) => (
            <Choice key={k} active={v.impact === k} tone={k === "stop" ? "red" : "blue"} onClick={() => set({ impact: k })} data-impact={k}>
              <span className="font-medium">{IMPACT[k].label}</span>
            </Choice>
          ))}
        </div>
      </Section>

      {!editing && (
        <Section title="Gửi cho nhóm nào?" hint="Không chắc thì để &quot;Không rõ&quot; — các trưởng nhóm sẽ nhận thông báo và chuyển đúng nhóm">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-field="team">
            <Choice active={!teamId} onClick={() => set({ teamId: "", assigneeId: "" })} data-team="">
              <span className="block font-medium">Không rõ</span>
              <span className="block text-xs text-slate-500">Để bộ phận phân loại</span>
            </Choice>
            {teams.map((t) => (
              <Choice key={t.teamId} active={String(teamId) === String(t.teamId)} onClick={() => set({ teamId: String(t.teamId), assigneeId: "" })} data-team={t.teamId}>
                <span className="flex items-center gap-1.5 font-medium">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: t.color || "#64748b" }} />{t.name}
                </span>
                {t.description && <span className="block truncate text-xs text-slate-500">{t.description}</span>}
              </Choice>
            ))}
          </div>
          {suggestTeam && String(teamId) !== String(suggestTeam.teamId) && (
            <button type="button" onClick={() => set({ teamId: String(suggestTeam.teamId), assigneeId: "" })} data-suggest-team
              className="mt-2 text-xs text-blue-700 hover:underline">
              Gợi ý theo {v.asset?.teamId ? "thiết bị" : "loại sự cố"}: <b>{suggestTeam.name}</b> — bấm để chọn
            </button>
          )}
        </Section>
      )}

      {handler && (
        <Section className="border-blue-200">
          <button type="button" onClick={() => setShowMore((x) => !x)} className="flex w-full items-center gap-2 text-left" aria-expanded={showMore}>
            <span className="flex-1">
              <span className="block text-sm font-semibold text-slate-800">{editing ? "Người báo & ưu tiên" : "Ghi hộ & xử lý"}</span>
              <span className="block text-xs text-slate-500">
                {editing ? "Chỉ người xử lý thấy phần này" : "Người khác báo qua Zalo / điện thoại? Ghi lại ở đây. Sự cố đã làm xong rồi? Chọn \"Đã xong\"."}
              </span>
            </span>
            <ChevronDown className={cn("h-5 w-5 text-slate-400 transition", showMore && "rotate-180")} />
          </button>
          {showMore && (
            <div className="mt-3 space-y-3">
              <Field label="Ai báo?">
                <div className="grid grid-cols-3 gap-2" data-field="reporter-mode">
                  <Choice active={v.reporterMode === "me"} onClick={() => pickReporterMode("me")} className="text-center">Tôi</Choice>
                  <Choice active={v.reporterMode === "user"} onClick={() => pickReporterMode("user")} className="text-center">Nhân viên</Choice>
                  <Choice active={v.reporterMode === "name"} onClick={() => pickReporterMode("name")} className="text-center">Ghi tên</Choice>
                </div>
              </Field>
              {v.reporterMode === "user" && (v.reporter
                ? <PersonChip name={v.reporter.name} avatar={v.reporter.avatar} hint={v.reporter.dept} onRemove={() => set({ reporter: null })} />
                : <PersonPicker onPick={(u) => set({ reporter: u })} placeholder="Tìm người báo theo tên, MSNV…" />)}
              {v.reporterMode === "name" && (
                <input className={inputCls} value={v.reporterName} onChange={(e) => set({ reporterName: e.target.value })} maxLength={150} placeholder="Tên người báo (vd: Chị Lan - Kế toán)" data-field="reporter-name" />
              )}
              {onBehalf && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Báo qua">
                    <select className={inputCls} value={v.source} onChange={(e) => set({ source: e.target.value })} data-field="source">
                      {Object.entries(SOURCE).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label="Liên hệ (SĐT / Zalo)">
                    <input className={inputCls} value={v.reporterContact} onChange={(e) => set({ reporterContact: e.target.value })} maxLength={150} />
                  </Field>
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Thời gian báo">
                  <input type="datetime-local" className={inputCls} value={v.reportedAt} max={toLocalInput(nowVn())} onChange={(e) => set({ reportedAt: e.target.value })} data-field="reported-at" />
                </Field>
                <Field label="Ưu tiên" hint={`Hạn xử lý: ${boot.sla[priority] || 24} giờ kể từ lúc báo`}>
                  <select className={inputCls} value={priority} onChange={(e) => set({ priority: e.target.value, priorityTouched: true })} data-field="priority">
                    {PRIORITY_ORDER.map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}
                  </select>
                </Field>
              </div>

              {!editing && (
                <>
                  <Field label="Tình trạng">
                    <div className="grid grid-cols-3 gap-2" data-field="initial">
                      {INITIAL.map(([k, label, hint]) => (
                        <Choice key={k} active={v.initialStatus === k} onClick={() => set({ initialStatus: k, assigneeId: k === "new" ? "" : v.assigneeId })} data-initial={k}>
                          <span className="block font-medium">{label}</span>
                          <span className="hidden text-xs text-slate-500 sm:block">{hint}</span>
                        </Choice>
                      ))}
                    </div>
                  </Field>
                  {v.initialStatus === "closed" && (
                    <Field label="Kết quả xử lý" required>
                      <textarea className={cn(inputCls, "resize-y")} rows={2} value={v.resolution} onChange={(e) => set({ resolution: e.target.value })} maxLength={4000}
                        placeholder="Đã làm gì, nguyên nhân" data-field="resolution" />
                    </Field>
                  )}
                  <div>
                    <Field label={`Người xử lý${team ? ` (nhóm ${team.name})` : ""}`} hint={v.initialStatus === "new" ? "Bỏ trống = để nhóm tự nhận" : "Bỏ trống = tôi xử lý"}>
                      <select className={inputCls} value={v.assigneeId} onChange={(e) => set({ assigneeId: e.target.value, initialStatus: e.target.value && v.initialStatus === "new" ? "doing" : v.initialStatus })} data-field="assignee">
                        <option value="">{v.initialStatus === "new" ? "— Chưa giao —" : `Tôi (${me.fullName || "bạn"})`}</option>
                        {!members.some((m) => m.id === me.userId) && <option value={me.userId}>Tôi ({me.fullName || "bạn"})</option>}
                        {members.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === me.userId ? " (tôi)" : ""}{m.dept ? ` · ${m.dept}` : ""}</option>)}
                      </select>
                    </Field>
                  </div>
                </>
              )}
              {editing && ["resolved", "closed"].includes(orig?.status) && (
                <Field label="Kết quả xử lý">
                  <textarea className={cn(inputCls, "resize-y")} rows={2} value={v.resolution} onChange={(e) => set({ resolution: e.target.value })} maxLength={4000} />
                </Field>
              )}
            </div>
          )}
        </Section>
      )}

      {!handler && (
        <p className="flex items-start gap-2 px-1 text-xs text-slate-500">
          <UserRound className="mt-0.5 h-4 w-4 shrink-0" />
          Bộ phận xử lý sẽ nhận thông báo ngay. Khi xử lý xong, bạn sẽ được báo để kiểm tra và bấm xác nhận.
        </p>
      )}

      {/* nút gửi dính dưới (điện thoại: nằm trên thanh tab) */}
      <div className="sticky bottom-[4.25rem] z-20 lg:bottom-4">
        <div className="flex gap-2 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur">
          {editing && <Link to={`${R.incidentView}/${id}`} className="inline-flex h-11 items-center rounded-lg px-4 text-sm font-medium text-slate-600 hover:bg-slate-100">Huỷ</Link>}
          <Button onClick={submit} loading={busy} icon={editing ? CheckCircle2 : v.initialStatus === "closed" ? CheckCircle2 : Send} className="h-11 flex-1 text-base" data-submit>
            {editing ? "Lưu" : handler && v.initialStatus === "closed" ? "Lưu sự cố đã xử lý" : handler && onBehalf ? "Ghi sự cố" : "Gửi báo sự cố"}
          </Button>
        </div>
      </div>
    </Page>
  );
}
