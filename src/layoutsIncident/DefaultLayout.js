// Layout module 19 "Quản lý sự cố" (khung chung ModuleShell) — 1 layout cho người báo, người xử lý, quản trị.
// Khởi động 1 lần (vai trò, loại sự cố, nhóm xử lý, cấu hình tệp); huy hiệu cập nhật 60 giây/lần khi tab đang mở.
//   Người báo (nhân viên):  Sự cố tôi báo · (+) Báo sự cố
//   Người xử lý / admin:    Sự cố · Việc của tôi · (+) · Thiết bị  (+ Cài đặt cho admin ở menu trái)
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, ClipboardList, LifeBuoy, Map as MapIcon, Monitor, Plus, Settings, UserCheck, X } from "lucide-react";
import config from "~/config";
import ModuleShell from "~/components/ModuleShell";
import { Skeleton, cn, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "~/pagesIncident/shared/api";
import { ensureBoot, refreshCounts, scStore, useSc } from "~/pagesIncident/shared/store";
import { fmtWhen, notificationLink, setServerNow } from "~/pagesIncident/shared/meta";
import { Avatar } from "~/pagesIncident/shared/components";
import { preloadWhenIdle } from "~/utils/lazyPage";

const R = config.routes;
const PULSE_MS = 60000;

const PAGES = [
  { preload: () => import("~/pagesIncident/TicketList") },
  { preload: () => import("~/pagesIncident/TicketDetail") },
  { preload: () => import("~/pagesIncident/TicketForm") },
];

function NotificationPanel({ onClose, mobile }) {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const load = useCallback(async () => {
    try { setRows(await scApi.notifications()); } catch (e) { setRows([]); toast.error(errorMessage(e)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const open = (n) => {
    onClose();
    if (!n.isRead) scApi.readNotifications({ ids: [n.notificationId] }).then(refreshCounts).catch(() => {});
    navigate(notificationLink(n, R));
  };
  const readAll = async () => {
    try { await scApi.readNotifications({ all: true }); setRows((xs) => xs?.map((x) => ({ ...x, isRead: true }))); refreshCounts(); } catch (e) { toast.error(errorMessage(e)); }
  };
  return (
    <div className={cn("flex flex-col bg-white", mobile ? "h-full" : "max-h-[70vh] w-[380px] rounded-xl border border-slate-200 shadow-2xl")}>
      <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <h3 className="flex-1 font-semibold text-slate-800">Thông báo</h3>
        <button type="button" onClick={readAll} className="text-xs font-medium text-blue-700 hover:underline">Đánh dấu đã đọc</button>
        {mobile && <button type="button" onClick={onClose} className="rounded p-1 text-slate-500 hover:bg-slate-100" aria-label="Đóng"><X className="h-5 w-5" /></button>}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto py-1">
        {!rows && <div className="space-y-3 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 w-full" />)}</div>}
        {rows?.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-400">Chưa có thông báo</p>}
        {rows?.map((n) => (
          <button key={n.notificationId} type="button" onClick={() => open(n)} className={cn("flex w-full gap-3 px-4 py-2.5 text-left hover:bg-slate-50", !n.isRead && "bg-blue-50/50")}>
            <span className="relative mt-0.5 shrink-0">
              <Avatar name={n.actorName || "?"} src={n.actorAvatar} size={30} />
              {!n.isRead && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-blue-600 ring-2 ring-white" />}
            </span>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm", n.isRead ? "text-slate-600" : "font-medium text-slate-900")}>{n.title}</span>
              {n.body && <span className="mt-0.5 block truncate text-xs text-slate-500">{n.body}</span>}
              <span className="mt-0.5 block text-[11px] text-slate-400">{fmtWhen(n.createdAt)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function BootSkeleton() {
  return (
    <div className="mx-auto max-w-4xl space-y-3 p-4" role="status" aria-label="Đang tải">
      <Skeleton className="h-8 w-1/2" />
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
    </div>
  );
}

export default function DefaultLayoutIncident({ children }) {
  const { pathname, search } = useLocation();
  const boot = useSc((s) => s.boot);
  const bootError = useSc((s) => s.bootError);
  const counts = useSc((s) => s.counts);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef(null);

  useEffect(() => { ensureBoot().then((b) => setServerNow(b.now)).catch(() => {}); preloadWhenIdle(...PAGES); }, []);
  useEffect(() => {
    let timer = null;
    const start = () => { clearInterval(timer); timer = setInterval(refreshCounts, PULSE_MS); };
    const onVis = () => { if (document.visibilityState === "visible") { refreshCounts(); start(); } else clearInterval(timer); };
    start();
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, []);
  // có thông báo mới → toast tiêu đề thông báo mới nhất
  const lastSeen = useRef(null);
  useEffect(() => {
    if (lastSeen.current !== null && counts.lastNotificationId > lastSeen.current && document.visibilityState === "visible") {
      scApi.notifications().then((rows) => { const n = rows.find((x) => !x.isRead); if (n) toast.info(n.title); }).catch(() => {});
    }
    lastSeen.current = counts.lastNotificationId;
  }, [counts.lastNotificationId]);
  useEffect(() => { setNotifOpen(false); }, [pathname]);
  useEffect(() => {
    if (!notifOpen) return undefined;
    const onDown = (e) => { if (window.innerWidth >= 1024 && !notifRef.current?.contains(e.target)) setNotifOpen(false); };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [notifOpen]);

  const me = boot?.me;
  const handler = !!me?.isHandler;
  const view = new URLSearchParams(search).get("view");
  const onList = pathname === R.incident || pathname.startsWith(`${R.incidentView}/`) || pathname.startsWith(`${R.incidentEdit}/`);
  const report = { to: R.incidentNew, label: "Báo sự cố", icon: Plus, active: pathname === R.incidentNew };
  const all = { to: R.incident, label: handler ? "Sự cố" : "Sự cố tôi báo", icon: ClipboardList, active: onList && view !== "mine" && view !== "reported",
    badge: handler ? counts.unassigned : counts.toConfirm };
  const mine = { to: `${R.incident}?view=mine`, label: "Việc của tôi", icon: UserCheck, active: pathname === R.incident && view === "mine", badge: counts.mine };
  const reported = { to: `${R.incident}?view=reported`, label: "Sự cố tôi báo", icon: LifeBuoy, active: pathname === R.incident && view === "reported", badge: counts.toConfirm };
  const assets = { to: R.incidentAssets, label: "Thiết bị", icon: Monitor };
  const map = { to: R.incidentMap, label: "Bản đồ", icon: MapIcon };
  const settings = { to: R.incidentSettings, label: "Cài đặt", icon: Settings, hidden: !me?.isAdmin };

  const sections = handler
    ? [{ items: [all, mine, reported, map] }, { title: "Danh mục", items: [assets, settings].filter((x) => !x.hidden) }]
    : [{ items: [all, map, assets] }];
  const tabs = handler
    ? [all, mine, { ...report, center: true }, map, assets]
    : [all, { ...report, center: true }, map];

  return (
    <ModuleShell
      title="Quản lý sự cố" icon={LifeBuoy} home={R.incident} moduleId={19}
      primary={report}
      sections={sections}
      tabs={boot ? tabs : []}
      headerActions={(
        <div ref={notifRef} className="relative">
          <button type="button" onClick={() => setNotifOpen((v) => !v)} title="Thông báo"
            className={cn("relative rounded-lg p-2 hover:bg-slate-100", notifOpen ? "bg-slate-100 text-blue-700" : "text-slate-600")}>
            <Bell className="h-5 w-5" />
            {counts.unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-semibold leading-[18px] text-white">
                {counts.unread > 99 ? "99+" : counts.unread}
              </span>
            )}
          </button>
          {notifOpen && (
            <>
              <div className="fixed inset-0 z-50 lg:hidden"><NotificationPanel mobile onClose={() => setNotifOpen(false)} /></div>
              <div className="absolute right-0 top-11 z-50 hidden lg:block"><NotificationPanel onClose={() => setNotifOpen(false)} /></div>
            </>
          )}
        </div>
      )}
    >
      {bootError && !boot ? (
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
          <p className="text-slate-600">{errorMessage(bootError, "Không tải được module Quản lý sự cố")}</p>
          <button type="button" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            onClick={() => { scStore.set({ bootError: null }); ensureBoot(true).then((b) => setServerNow(b.now)).catch(() => {}); }}>
            Thử lại
          </button>
          <Link to={R.homeMain} className="text-sm text-blue-700 hover:underline">Về trang chủ</Link>
        </div>
      ) : !boot ? (
        <BootSkeleton />
      ) : (
        <Suspense fallback={<BootSkeleton />}>{children}</Suspense>
      )}
    </ModuleShell>
  );
}
