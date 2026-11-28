// Bản đồ xưởng — nhìn nhanh máy nào đang có sự cố.
//   Thiết bị tô màu: đỏ = còn sự cố chưa xong · vàng = đã xử lý, chờ xác nhận · xanh lá = không có sự cố · xám = ngừng dùng.
//   Bấm thiết bị đỏ / vàng có đúng 1 sự cố → mở thẳng chi tiết sự cố (người xử lý); còn lại → hộp: danh sách sự cố, Báo sự cố, Xem thiết bị.
//   Tự cập nhật màu 30 giây / lần khi tab đang mở. ?focus=<assetId> → làm nổi + cuộn tới thiết bị (mở từ trang thiết bị).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Map as MapIcon, Maximize2, Minus, Pencil, Plus, RefreshCw, Search } from "lucide-react";
import config from "~/config";
import { EmptyState, ErrorBox, Modal, Skeleton, cn, inputCls } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "../shared/api";
import { useSc } from "../shared/store";
import { norm, nowVn, setServerNow, ticketCode } from "../shared/meta";
import { CategoryIcon, Page, PriorityBadge, SlaBadge, StatusChip } from "../shared/components";
import { CELL, HEAD, TONES } from "../shared/mapModel";
import MapCanvas from "../shared/MapCanvas";

const R = config.routes;
const LAST = "sc_last_map";
const POLL_MS = 30000;

function AssetSheet({ assetId, info, onClose, handler }) {
  const t = TONES[info?.tone] || TONES.gray;
  return (
    <Modal open onClose={onClose} title={info ? `${info.code} · ${info.name}` : "Thiết bị"} size="sm">
      {!info ? <p className="text-sm text-slate-500">Thiết bị này không còn trong danh mục.</p> : (
        <div className="space-y-3" data-asset-sheet={assetId}>
          <div className="flex items-center gap-3">
            <CategoryIcon icon={info.categoryIcon} color={info.categoryColor} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-slate-600">{[info.categoryName, info.location].filter(Boolean).join(" · ")}</p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold" style={{ color: t.stroke }}>
                <span className="h-3 w-3 rounded-sm" style={{ background: t.fill }} /> {t.label}
              </p>
            </div>
          </div>
          {info.tickets.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {info.tickets.map((x) => (
                <li key={x.ticketId}>
                  <Link to={`${R.incidentView}/${x.ticketId}`} className="block px-3 py-2 hover:bg-slate-50">
                    <span className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 text-sm font-medium text-slate-900">{x.title}</span>
                      <PriorityBadge priority={x.priority} />
                    </span>
                    <span className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-slate-500">
                      <span className="tabular-nums">{ticketCode(x.ticketId)}</span>
                      <StatusChip status={x.status} />
                      {x.status !== "resolved" && <SlaBadge t={x} now={nowVn()} />}
                      {x.assigneeName && <span>{x.assigneeName}</span>}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {info.tickets.length === 0 && (info.open > 0 || info.waiting > 0) && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
              Thiết bị đang có {info.open + info.waiting} sự cố — {info.open ? "bộ phận xử lý đang làm" : "đã xử lý, chờ người báo xác nhận"}.
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Link to={`${R.incidentNew}?asset=${encodeURIComponent(info.code)}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-blue-700 text-sm font-semibold text-white hover:bg-blue-800">
              <Plus className="h-4 w-4" /> {handler ? "Ghi sự cố" : "Báo sự cố"}
            </Link>
            <Link to={`${R.incidentAssets}/${assetId}`}
              className="inline-flex h-10 items-center justify-center rounded-lg text-sm font-medium text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50">
              Xem thiết bị
            </Link>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default function MapView() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const me = useSc((s) => s.boot?.me);
  const [maps, setMaps] = useState(null);
  const [listError, setListError] = useState(null);
  const [m, setM] = useState(null);
  const [error, setError] = useState(null);
  const [zoom, setZoom] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(() => Number(params.get("focus")) || null);
  const box = useRef(null);

  useEffect(() => { scApi.maps().then(setMaps).catch((e) => setListError(errorMessage(e))); }, []);
  useEffect(() => {
    if (!id) return;
    setM(null); setError(null); setZoom(null);
    scApi.map(id).then((x) => { setM(x); setServerNow(x.now); try { localStorage.setItem(LAST, id); } catch { /* không lưu được thì thôi */ } })
      .catch((e) => setError(errorMessage(e)));
  }, [id]);

  // cập nhật màu định kỳ
  const refresh = useCallback(async (manual) => {
    if (!id) return;
    if (manual) setRefreshing(true);
    try { const s = await scApi.mapStatus(id); setM((x) => (x ? { ...x, status: s.status } : x)); setServerNow(s.now); } catch { /* lần sau thử lại */ } finally { setRefreshing(false); }
  }, [id]);
  useEffect(() => {
    let timer = setInterval(() => refresh(), POLL_MS);
    const onVis = () => {
      clearInterval(timer);
      if (document.visibilityState === "visible") { refresh(); timer = setInterval(() => refresh(), POLL_MS); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [refresh]);

  // vừa khung: lần đầu mở bản đồ
  const baseW = m ? HEAD + m.cols * CELL : 0;
  useEffect(() => {
    if (!m || zoom !== null || !box.current) return;
    // vừa chiều ngang; điện thoại không nhỏ hơn 0,45 (vẫn đọc được mã máy — kéo ngón tay để xem phần còn lại)
    const fit = (box.current.clientWidth - 16) / baseW;
    setZoom(Math.max(window.innerWidth < 640 ? 0.45 : 0.3, Math.min(1.5, Math.round(fit * 20) / 20)));
  }, [m, zoom, baseW]);

  // cuộn tới thiết bị đang làm nổi
  useEffect(() => {
    if (!m || !zoom || !focus || !box.current) return;
    const s = m.data.shapes.find((x) => x.kind === "asset" && x.assetId === focus);
    if (!s) return;
    const cx = (HEAD + (s.x + s.w / 2) * CELL) * zoom;
    const cy = (HEAD + (s.y + s.h / 2) * CELL) * zoom;
    box.current.scrollTo({ left: cx - box.current.clientWidth / 2, top: cy - box.current.clientHeight / 2, behavior: "smooth" });
  }, [m, zoom, focus]);

  const status = useMemo(() => m?.status || {}, [m]);
  const counts = useMemo(() => {
    const c = { red: 0, amber: 0, green: 0, gray: 0 };
    for (const s of m?.data.shapes || []) if (s.kind === "asset") c[status[s.assetId]?.tone || "gray"] += 1;
    return c;
  }, [m, status]);

  const search = (text) => {
    setQ(text);
    const words = norm(text.trim()).split(/\s+/).filter(Boolean);
    if (!words.length || !m) return;
    const hit = m.data.shapes.find((s) => s.kind === "asset" && status[s.assetId]
      && words.every((w) => norm(`${status[s.assetId].code} ${status[s.assetId].name}`).includes(w)));
    if (hit) setFocus(hit.assetId);
  };

  const onAssetClick = (assetId) => {
    const info = status[assetId];
    // đỏ / vàng có đúng 1 sự cố xem được → vào thẳng trang sự cố để hoàn tất cho nhanh
    if (info && ["red", "amber"].includes(info.tone) && info.tickets.length === 1) {
      navigate(`${R.incidentView}/${info.tickets[0].ticketId}`);
      return;
    }
    setSheet(assetId);
  };

  // /incident/map → bản đồ xem lần trước, không có thì bản đồ đầu tiên
  if (!id) {
    if (listError) return <Page><ErrorBox message={listError} /></Page>;
    if (!maps) return <Page wide><Skeleton className="h-[60vh] w-full rounded-xl" /></Page>;
    if (maps.length) {
      let last = null;
      try { last = localStorage.getItem(LAST); } catch { /* bỏ qua */ }
      const pick = maps.find((x) => String(x.mapId) === last) || maps[0];
      return <Navigate to={`${R.incidentMap}/${pick.mapId}`} replace />;
    }
    return (
      <Page>
        <EmptyState icon={MapIcon} title="Chưa có bản đồ xưởng">
          {me?.isHandler ? (
            <Link to={`${R.incidentMap}/new`} className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white">
              <Plus className="h-4 w-4" /> Vẽ bản đồ đầu tiên
            </Link>
          ) : "Người xử lý / quản trị sẽ vẽ bản đồ xưởng ở đây."}
        </EmptyState>
      </Page>
    );
  }

  const setZ = (z) => setZoom(Math.max(0.25, Math.min(3, Math.round(z * 20) / 20)));

  return (
    <Page wide className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* inputCls có sẵn w-full → bọc div để giới hạn độ rộng (xem CLAUDE.md: cn() không gộp lớp trùng) */}
        <div className="min-w-[160px] flex-1 sm:max-w-xs sm:flex-none">
          <select className={cn(inputCls, "font-semibold")} value={id}
            onChange={(e) => navigate(`${R.incidentMap}/${e.target.value}`)} aria-label="Chọn bản đồ" data-map-select>
            {(maps || (m ? [{ mapId: m.mapId, name: m.name }] : [])).map((x) => <option key={x.mapId} value={x.mapId}>{x.name}</option>)}
          </select>
        </div>
        <label className="relative min-w-[140px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input value={q} onChange={(e) => search(e.target.value)} placeholder="Tìm thiết bị trên bản đồ…" className={cn(inputCls, "pl-9")} />
        </label>
        <span className="flex-1" />
        {m?.canEdit && (
          <>
            <Link to={`${R.incidentMap}/new`} className="inline-flex h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50" title="Thêm bản đồ">
              <Plus className="h-4 w-4" /><span className="hidden sm:inline">Bản đồ mới</span>
            </Link>
            <Link to={`${R.incidentMap}/${id}/edit`} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-sm font-semibold text-white hover:bg-blue-800" data-edit-map>
              <Pencil className="h-4 w-4" /> Sửa bản đồ
            </Link>
          </>
        )}
      </div>

      {/* chú thích màu + số lượng */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm" data-legend>
        {["red", "amber", "green", "gray"].map((k) => (
          <span key={k} className={cn("inline-flex items-center gap-1.5", !counts[k] && k !== "green" && "opacity-50")}>
            <span className="h-3.5 w-3.5 rounded" style={{ background: TONES[k].fill }} />
            <span className="text-slate-700">{TONES[k].label}</span>
            <b className="tabular-nums" style={{ color: TONES[k].stroke }}>{counts[k]}</b>
          </span>
        ))}
      </div>

      {error ? <ErrorBox message={error} onRetry={() => navigate(0)} /> : (
        <div className="relative">
          <div ref={box} className="h-[calc(100dvh-15rem)] min-h-[320px] overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2 lg:h-[calc(100dvh-12rem)]" data-map-box>
            {!m || zoom === null ? <Skeleton className="h-full w-full rounded-lg" /> : (
              <MapCanvas cols={m.cols} rows={m.rows} runs={m.data.cells} shapes={m.data.shapes} zoom={zoom} assets={status}
                focusId={focus} onAssetClick={onAssetClick} />
            )}
          </div>
          {m && zoom !== null && (
            <div className="absolute bottom-3 right-3 flex flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
              <button type="button" onClick={() => setZ(zoom * 1.25)} className="p-2 text-slate-600 hover:bg-slate-100" aria-label="Phóng to"><Plus className="h-4 w-4" /></button>
              <button type="button" onClick={() => setZ(zoom / 1.25)} className="border-t border-slate-100 p-2 text-slate-600 hover:bg-slate-100" aria-label="Thu nhỏ"><Minus className="h-4 w-4" /></button>
              <button type="button" onClick={() => setZ((box.current.clientWidth - 16) / baseW)} className="border-t border-slate-100 p-2 text-slate-600 hover:bg-slate-100" aria-label="Vừa khung"><Maximize2 className="h-4 w-4" /></button>
              <button type="button" onClick={() => refresh(true)} className="border-t border-slate-100 p-2 text-slate-600 hover:bg-slate-100" aria-label="Cập nhật màu"><RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} /></button>
            </div>
          )}
        </div>
      )}
      {m && counts.red + counts.amber + counts.green + counts.gray === 0 && (
        <p className="text-sm text-slate-500">Bản đồ chưa đặt thiết bị nào{m.canEdit ? " — bấm \"Sửa bản đồ\" để đặt." : "."}</p>
      )}
      {m && <p className="text-right text-xs text-slate-400">Cập nhật màu tự động 30 giây / lần{m.updatedByName ? ` · vẽ bởi ${m.updatedByName}` : ""}</p>}

      {sheet && <AssetSheet assetId={sheet} info={status[sheet]} handler={me?.isHandler} onClose={() => setSheet(null)} />}
    </Page>
  );
}
