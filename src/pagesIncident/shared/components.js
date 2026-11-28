// Thành phần giao diện dùng chung của module 19 "Quản lý sự cố" (Tailwind, ưu tiên điện thoại)
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Check, MapPin, Paperclip, Search, X } from "lucide-react";
import config from "~/config";
import { cn, inputCls } from "~/pagesForm/shared/ui";
import { IMPACT, PRIORITY, STATUS, fmtWhen, norm, slaInfo, ticketCode } from "./meta";
import { iconOf } from "./icons";
import { ensureDirectory, useSc } from "./store";

const R = config.routes;

/** Vùng nội dung 1 trang — chừa chỗ thanh tab dưới trên điện thoại */
export function Page({ children, className, wide }) {
  return <div className={cn("mx-auto px-3 py-4 pb-24 sm:px-4 lg:px-6 lg:py-6 lg:pb-6", wide ? "max-w-7xl" : "max-w-3xl", className)}>{children}</div>;
}

const initials = (name) => String(name || "?").trim().split(/\s+/).slice(-2).map((w) => w[0]).join("").toUpperCase();
const HUES = ["bg-blue-100 text-blue-700", "bg-emerald-100 text-emerald-700", "bg-amber-100 text-amber-800", "bg-violet-100 text-violet-700", "bg-rose-100 text-rose-700", "bg-cyan-100 text-cyan-700"];

export function Avatar({ name, src, size = 32, className }) {
  const [bad, setBad] = useState(false);
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.36) };
  if (src && !bad) return <img src={src} alt="" style={style} onError={() => setBad(true)} className={cn("shrink-0 rounded-full object-cover", className)} />;
  const hue = HUES[[...String(name || "")].reduce((a, c) => a + c.charCodeAt(0), 0) % HUES.length];
  return <span style={style} className={cn("flex shrink-0 items-center justify-center rounded-full font-semibold", hue, className)}>{initials(name)}</span>;
}

/** Trạng thái = chấm màu + chữ */
export function StatusChip({ status, className }) {
  const s = STATUS[status] || STATUS.new;
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-xs font-medium", s.text, className)} data-status={status}>
      <span className={cn("h-2 w-2 shrink-0 rounded-full", s.dot)} /> {s.label}
    </span>
  );
}

/** Ưu tiên: chỉ nổi bật khi Khẩn cấp / Cao */
export function PriorityBadge({ priority, always }) {
  const p = PRIORITY[priority];
  if (!p || (!always && !["urgent", "high"].includes(priority))) return null;
  return <span className={cn("inline-flex whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-semibold leading-none", p.cls)}>{p.label}</span>;
}

export function CategoryIcon({ icon, color, size = "h-9 w-9", className }) {
  const Icon = iconOf(icon);
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-lg", size, className)} style={{ background: `${color || "#64748b"}1a`, color: color || "#64748b" }}>
      <Icon className="h-1/2 w-1/2" />
    </span>
  );
}

export function SlaBadge({ t, now, className }) {
  const s = slaInfo(t, now);
  if (!s) return null;
  return (
    <span className={cn("whitespace-nowrap text-xs tabular-nums",
      s.tone === "red" ? "font-semibold text-red-600" : s.tone === "amber" ? "font-medium text-amber-700" : s.tone === "green" ? "text-emerald-700" : "text-slate-500", className)}>
      {s.text}
    </span>
  );
}

/** true từ 1024 px trở lên — chỉ dựng 1 bản (bảng hoặc thẻ) */
export function useIsDesktop() {
  const [v, setV] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const m = window.matchMedia("(min-width: 1024px)");
    const on = () => setV(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return v;
}

/** 1 sự cố dạng thẻ (điện thoại) */
export function TicketCard({ t, now }) {
  const open = ["new", "doing", "paused"].includes(t.status);
  return (
    <Link to={`${R.incidentView}/${t.ticketId}`} data-ticket={t.ticketId}
      className={cn("flex gap-3 rounded-xl border bg-white p-3 transition active:bg-slate-50",
        t.overdue ? "border-red-200" : t.status === "new" ? "border-red-100" : "border-slate-200 hover:border-blue-300")}>
      <CategoryIcon icon={t.categoryIcon} color={t.categoryColor} />
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <p className={cn("line-clamp-2 flex-1 text-[15px] leading-snug", open ? "font-semibold text-slate-900" : "text-slate-700")}>{t.title}</p>
          <PriorityBadge priority={t.priority} />
        </div>
        <p className="mt-0.5 truncate text-xs text-slate-500">
          {[t.assetName && `${t.assetCode} · ${t.assetName}`, t.location].filter(Boolean).join(" · ") || t.categoryName}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
          <StatusChip status={t.status} />
          {open && <SlaBadge t={t} now={now} />}
          <span className="truncate">{t.assigneeName || t.teamName || "Chưa có nhóm"}</span>
          <span className="ml-auto tabular-nums text-slate-400">{ticketCode(t.ticketId)} · {fmtWhen(t.reportedAt)}</span>
        </div>
      </div>
    </Link>
  );
}

/**
 * Danh sách sự cố: máy tính = bảng (Mã · Người báo · Thời gian báo · Loại / thiết bị · Mô tả · Người xử lý · Ảnh hưởng · Trạng thái · Hạn / xong);
 * điện thoại = thẻ.
 */
export function TicketList({ rows, now }) {
  const desktop = useIsDesktop();
  if (!desktop) return <div className="space-y-2">{rows.map((t) => <TicketCard key={t.ticketId} t={t} now={now} />)}</div>;
  const th = "whitespace-nowrap px-3 py-2.5 text-left text-xs font-semibold text-slate-500";
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="w-full min-w-[1100px] text-sm" data-ticket-table>
        <thead className="border-b border-slate-200 bg-slate-50/60">
          <tr>
            <th className={th}>Mã</th><th className={th}>Người báo</th><th className={th}>Thời gian báo</th><th className={th}>Loại / thiết bị</th>
            <th className={cn(th, "w-[28%]")}>Mô tả</th><th className={th}>Người xử lý</th><th className={th}>Ảnh hưởng</th>
            <th className={th}>Trạng thái</th><th className={th}>Hạn / xử lý xong</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.map((t) => {
            const to = `${R.incidentView}/${t.ticketId}`;
            const open = ["new", "doing", "paused"].includes(t.status);
            return (
              <tr key={t.ticketId} className={cn("align-top hover:bg-slate-50", t.overdue && "bg-red-50/40")} data-ticket={t.ticketId}>
                <td className="whitespace-nowrap px-3 py-2.5"><Link to={to} className="font-semibold tabular-nums text-blue-700 hover:underline">{ticketCode(t.ticketId)}</Link></td>
                <td className="px-3 py-2.5 text-slate-700">
                  <span className="block max-w-[150px] truncate">{t.reporterName || "—"}</span>
                  {t.source !== "web" && <span className="text-[11px] text-slate-400">qua {t.source === "phone" ? "điện thoại" : t.source === "direct" ? "trực tiếp" : t.source}</span>}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-600">{fmtWhen(t.reportedAt)}</td>
                <td className="px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <CategoryIcon icon={t.categoryIcon} color={t.categoryColor} size="h-7 w-7" />
                    <span className="min-w-0">
                      <span className="block max-w-[170px] truncate text-slate-800">{t.assetName || t.categoryName}</span>
                      {(t.assetCode || t.location) && <span className="block max-w-[170px] truncate text-xs text-slate-400">{t.assetCode || t.location}</span>}
                    </span>
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <Link to={to} className={cn("line-clamp-2 break-words hover:text-blue-700", open ? "font-medium text-slate-900" : "text-slate-600")}>
                    {t.title}
                  </Link>
                  <span className="mt-0.5 flex items-center gap-2">
                    <PriorityBadge priority={t.priority} />
                    {t.fileCount > 0 && <span className="inline-flex items-center gap-0.5 text-[11px] text-slate-400"><Paperclip className="h-3 w-3" />{t.fileCount}</span>}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-slate-700">
                  <span className="block max-w-[150px] truncate">{t.assigneeName || <span className="text-slate-400">—</span>}</span>
                  {t.teamName && <span className="block max-w-[150px] truncate text-xs text-slate-400">{t.teamName}</span>}
                </td>
                <td className={cn("whitespace-nowrap px-3 py-2.5 text-xs", t.impact === "stop" ? "font-semibold text-red-600" : "text-slate-600")}>{IMPACT[t.impact]?.short}</td>
                <td className="px-3 py-2.5"><StatusChip status={t.status} /></td>
                <td className="whitespace-nowrap px-3 py-2.5 text-xs">
                  {open || t.status === "resolved" ? <SlaBadge t={t} now={now} /> : <span className="tabular-nums text-slate-500">{fmtWhen(t.resolvedAt || t.closedAt)}</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Nhóm nút lọc dạng viên thuốc (cuộn ngang khi hẹp). Không lề âm (xem pagesProject/shared/components.js Pills). */
export function Pills({ value, onChange, items }) {
  return (
    <div className="flex min-w-0 max-w-full gap-1.5 overflow-x-auto pb-1">
      {items.map(([k, label, n, tone]) => (
        <button key={k} type="button" onClick={() => onChange(k)} data-pill={k}
          className={cn("shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition",
            value === k ? "bg-blue-700 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50")}>
          {label}
          {n ? <span className={cn("ml-1.5 tabular-nums", value === k ? "text-blue-100" : tone === "red" ? "font-semibold text-red-600" : "text-slate-400")}>{n}</span> : null}
        </button>
      ))}
    </div>
  );
}

/**
 * Ô chọn người (tìm không dấu theo tên / MSNV / phòng) từ danh bạ nhân viên đang làm việc.
 * onPick(user) — chọn xong xoá ô tìm. excludeIds: ẩn người đã chọn. people: giới hạn trong danh sách này (vd thành viên nhóm).
 */
export function PersonPicker({ onPick, excludeIds = [], people, placeholder = "Tìm nhân viên theo tên, MSNV…", autoFocus, className }) {
  const dir = useSc((s) => s.dir);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => { if (!people) ensureDirectory().catch(() => {}); }, [people]);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); };
  }, [open]);
  const list = people || dir;
  const ex = useMemo(() => new Set(excludeIds), [excludeIds]);
  const results = useMemo(() => {
    if (!list) return [];
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    const out = [];
    for (const u of list) {
      if (ex.has(u.id)) continue;
      const hay = norm(`${u.name} ${u.msnv || ""} ${u.dept || ""}`);
      if (words.every((w) => hay.includes(w))) out.push(u);
      if (out.length >= 40) break;
    }
    return out;
  }, [list, q, ex]);

  return (
    <div ref={box} className={cn("relative", className)}>
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input value={q} autoFocus={autoFocus} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          placeholder={placeholder} className={cn(inputCls, "pl-9")} />
        {q && <button type="button" onClick={() => setQ("")} className="absolute right-2 top-2 rounded p-0.5 text-slate-400 hover:text-slate-700" aria-label="Xoá"><X className="h-4 w-4" /></button>}
      </label>
      {open && (
        <ul className="absolute inset-x-0 z-40 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {!list && <li className="px-3 py-3 text-sm text-slate-400">Đang tải danh bạ…</li>}
          {list && !results.length && <li className="px-3 py-3 text-sm text-slate-400">Không tìm thấy</li>}
          {results.map((u) => (
            <li key={u.id}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onPick(u); setQ(""); setOpen(false); }}
                className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-slate-50">
                <Avatar name={u.name} src={u.avatar} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-800">{u.name}</span>
                  <span className="block truncate text-xs text-slate-400">{[u.msnv, u.dept].filter(Boolean).join(" · ")}</span>
                </span>
                <Check className="h-4 w-4 text-transparent" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Người đã chọn (có nút bỏ) */
export function PersonChip({ name, avatar, onRemove, hint }) {
  return (
    <span className="inline-flex max-w-full items-center gap-2 rounded-lg border border-slate-200 bg-white py-1 pl-1 pr-2 text-sm">
      <Avatar name={name} src={avatar} size={24} />
      <span className="min-w-0 truncate text-slate-800">{name}</span>
      {hint && <span className="shrink-0 text-xs text-slate-400">{hint}</span>}
      {onRemove && <button type="button" onClick={onRemove} className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Bỏ"><X className="h-3.5 w-3.5" /></button>}
    </span>
  );
}

/** Ô số liệu đầu trang (bấm = lọc) */
export function KpiTile({ label, value, tone = "slate", icon: Icon, active, onClick }) {
  const tones = {
    slate: "text-slate-900", blue: "text-blue-700", red: "text-red-600", green: "text-emerald-700", violet: "text-violet-700", amber: "text-amber-700",
  };
  return (
    <button type="button" onClick={onClick} data-kpi={label}
      className={cn("flex min-w-0 items-center gap-3 rounded-xl border bg-white px-3 py-2.5 text-left transition sm:px-4 sm:py-3",
        active ? "border-blue-500 ring-2 ring-blue-100" : "border-slate-200 hover:border-slate-300")}>
      {Icon && <Icon className={cn("hidden h-8 w-8 shrink-0 rounded-lg p-1.5 sm:block", tones[tone], "bg-slate-50")} />}
      <span className="min-w-0">
        <span className="block truncate text-xs text-slate-500 sm:text-sm">{label}</span>
        <span className={cn("block text-xl font-bold tabular-nums sm:text-2xl", tones[tone])}>{value}</span>
      </span>
    </button>
  );
}

/** Thiết bị / vị trí gọn 1 dòng */
export function AssetLine({ t }) {
  const parts = [t.assetName && `${t.assetCode} · ${t.assetName}`, t.location || t.assetLocation].filter(Boolean);
  if (!parts.length) return null;
  return <span className="inline-flex min-w-0 items-center gap-1 text-sm text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" /><span className="truncate">{parts.join(" · ")}</span></span>;
}
