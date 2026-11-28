// Chi tiết 1 thiết bị: thông tin, tem QR (in / tải), lịch sử sự cố (máy này hay hỏng gì, ai sửa, mất bao lâu), báo sự cố cho máy này.
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Map as MapIcon, MapPin, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import config from "~/config";
import { Button, ErrorBox, Skeleton, confirmDialog, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "../shared/api";
import { useSc } from "../shared/store";
import { fmtDuration, fmtWhen, nowVn, ticketCode } from "../shared/meta";
import { CategoryIcon, Page, SlaBadge, StatusChip } from "../shared/components";
import AssetForm from "../shared/AssetForm";
import { forgetAssets } from "../shared/AssetPicker";
import { QrCode, printLabels } from "../shared/qr";

const R = config.routes;

const Info = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="mt-0.5 break-words text-sm text-slate-800">{children || <span className="text-slate-400">—</span>}</dd>
  </div>
);

export default function AssetDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isAdmin = useSc((s) => s.boot?.me?.isAdmin);
  const [a, setA] = useState(null);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(false);

  const load = useCallback(async () => {
    try { setA(await scApi.asset(id)); setError(null); } catch (e) { setError(errorMessage(e)); }
  }, [id]);
  useEffect(() => { setA(null); load(); }, [load]);

  const remove = async () => {
    if (!(await confirmDialog({ title: "Xoá thiết bị", message: `Xoá hẳn ${a.code} · ${a.name}?`, confirmText: "Xoá", danger: true }))) return;
    try { await scApi.deleteAsset(a.assetId); forgetAssets(); toast.success("Đã xoá thiết bị"); navigate(R.incidentAssets, { replace: true }); } catch (e) { toast.error(errorMessage(e)); }
  };

  if (error && !a) return <Page><ErrorBox message={error} onRetry={load} /></Page>;
  if (!a) return <Page><Skeleton className="h-48 w-full rounded-xl" /><Skeleton className="mt-3 h-40 w-full rounded-xl" /></Page>;

  const open = a.tickets.filter((t) => ["new", "doing", "paused"].includes(t.status)).length;
  const done = a.tickets.filter((t) => t.resolvedAt);
  const now = nowVn();

  return (
    <Page className="space-y-3">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(R.incidentAssets))} aria-label="Quay lại" className="rounded-lg p-1 text-slate-500 hover:bg-slate-200"><ArrowLeft className="h-5 w-5" /></button>
        <span className="flex-1 text-sm font-semibold text-slate-500">Thiết bị</span>
        {a.canEdit && <button type="button" onClick={() => setEditing(true)} title="Sửa" aria-label="Sửa" className="rounded-lg p-2 text-slate-500 hover:bg-slate-200"><Pencil className="h-4 w-4" /></button>}
        {isAdmin && a.tickets.length === 0 && <button type="button" onClick={remove} title="Xoá" aria-label="Xoá" className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <div className="flex flex-col gap-4 sm:flex-row">
          <div className="min-w-0 flex-1">
            <div className="flex items-start gap-3">
              <CategoryIcon icon={a.categoryIcon} color={a.categoryColor} size="h-11 w-11" />
              <div className="min-w-0">
                <p className="text-sm font-semibold tabular-nums text-blue-700">{a.code}{!a.isActive && <span className="ml-2 text-xs font-normal text-slate-400">Ngừng sử dụng</span>}</p>
                <h1 className="text-lg font-semibold leading-snug text-slate-900 sm:text-xl">{a.name}</h1>
                {a.location && <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-600"><MapPin className="h-3.5 w-3.5 text-slate-400" />{a.location}</p>}
              </div>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
              <Info label="Loại">{a.categoryName}</Info>
              <Info label="Phòng ban quản lý">{a.departmentName}</Info>
              <Info label="Nhóm xử lý">{a.teamName}</Info>
              <Info label="Sự cố chưa xong"><span className={open ? "font-semibold text-red-600" : ""}>{open}</span> / {a.tickets.length} sự cố</Info>
              {a.note && <div className="col-span-2"><Info label="Ghi chú"><span className="whitespace-pre-wrap">{a.note}</span></Info></div>}
            </dl>
          </div>
          <div className="flex flex-col items-center gap-2 sm:w-48">
            <QrCode code={a.code} size={150} className="rounded-lg bg-white" />
            <p className="text-center text-xs text-slate-500">Quét bằng camera điện thoại để báo sự cố cho máy này</p>
            {a.canEdit && <Button variant="secondary" size="sm" icon={Printer} onClick={() => printLabels([a]).catch((e) => toast.error(e.message))}>In tem</Button>}
          </div>
        </div>
        {a.maps?.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-slate-500">Trên bản đồ:</span>
            {a.maps.map((m) => (
              <Link key={m.mapId} to={`${R.incidentMap}/${m.mapId}?focus=${a.assetId}`} className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 font-medium text-blue-700 hover:bg-blue-100">
                <MapIcon className="h-3.5 w-3.5" /> {m.name}
              </Link>
            ))}
          </div>
        )}
        <Link to={`${R.incidentNew}?asset=${encodeURIComponent(a.code)}`}
          className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800">
          <Plus className="h-4 w-4" /> Báo sự cố cho thiết bị này
        </Link>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-slate-800">Lịch sử sự cố</h2>
        {done.length > 0 && (
          <p className="mt-0.5 text-xs text-slate-500">
            {done.length} lần đã xử lý · đúng hạn {done.filter((t) => t.onTime).length}/{done.length}
          </p>
        )}
        {a.tickets.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">Chưa có sự cố nào</p> : (
          <ol className="mt-3 divide-y divide-slate-100" data-asset-history>
            {a.tickets.map((t) => (
              <li key={t.ticketId}>
                <Link to={`${R.incidentView}/${t.ticketId}`} className="block py-2.5 hover:bg-slate-50">
                  <div className="flex items-start gap-2">
                    <p className="min-w-0 flex-1 text-sm font-medium text-slate-900">{t.title}</p>
                    <span className="shrink-0 text-xs tabular-nums text-slate-400">{ticketCode(t.ticketId)}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                    <StatusChip status={t.status} />
                    <span className="tabular-nums">{fmtWhen(t.reportedAt)}</span>
                    {t.assigneeName && <span>{t.assigneeName}</span>}
                    {t.resolvedAt ? <span>xử lý {fmtDuration(t.reportedAt, t.resolvedAt)}</span> : <SlaBadge t={t} now={now} />}
                  </div>
                  {t.resolutionPreview && <p className="mt-1 line-clamp-2 text-xs text-emerald-800">→ {t.resolutionPreview}</p>}
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      {editing && <AssetForm asset={a} onClose={() => setEditing(false)} onSaved={() => load()} />}
    </Page>
  );
}
