// Ô chọn thiết bị: tìm không dấu theo mã / tên / vị trí trong danh mục thiết bị đang dùng (tải 1 lần, nhớ trong phiên).
// Đã chọn → hiện thẻ thiết bị (mã · tên · vị trí) + nút bỏ.
import { useEffect, useMemo, useRef, useState } from "react";
import { MapPin, Monitor, Search, X } from "lucide-react";
import { cn, inputCls } from "~/pagesForm/shared/ui";
import { scApi } from "./api";
import { norm } from "./meta";

let cache = null;      // { at, rows }
let pending = null;
export function loadAssets(force = false) {
  if (cache && !force && Date.now() - cache.at < 5 * 60000) return Promise.resolve(cache.rows);
  if (!pending) {
    pending = scApi.assets({ active: 1 }, { silent: true })
      .then((rows) => { cache = { at: Date.now(), rows }; return rows; })
      .finally(() => { pending = null; });
  }
  return pending;
}
export const forgetAssets = () => { cache = null; };

/**
 * @param value      thiết bị đang chọn { assetId, code, name, location, categoryId, teamId } | null
 * @param onChange   (asset | null)
 * @param categoryId ưu tiên thiết bị cùng loại lên đầu
 */
export default function AssetPicker({ value, onChange, categoryId }) {
  const [rows, setRows] = useState(cache?.rows || null);
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => { loadAssets().then(setRows).catch(() => setRows([])); }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); };
  }, [open]);
  const results = useMemo(() => {
    if (!rows) return [];
    const words = norm(q.trim()).split(/\s+/).filter(Boolean);
    const hit = rows.filter((a) => words.every((w) => norm(`${a.code} ${a.name} ${a.location || ""}`).includes(w)));
    if (categoryId) hit.sort((a, b) => (a.categoryId === Number(categoryId) ? 0 : 1) - (b.categoryId === Number(categoryId) ? 0 : 1));
    return hit.slice(0, 50);
  }, [rows, q, categoryId]);

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-2" data-asset-chosen={value.code}>
        <Monitor className="h-5 w-5 shrink-0 text-blue-600" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-slate-900">{value.code} · {value.name}</span>
          {value.location && <span className="flex items-center gap-1 truncate text-xs text-slate-500"><MapPin className="h-3 w-3" />{value.location}</span>}
        </span>
        <button type="button" onClick={() => onChange(null)} className="rounded p-1 text-slate-400 hover:bg-white hover:text-slate-700" aria-label="Bỏ thiết bị"><X className="h-4 w-4" /></button>
      </div>
    );
  }
  return (
    <div ref={box} className="relative">
      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <input value={q} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }}
          placeholder={rows?.length === 0 ? "Chưa có thiết bị nào trong danh mục" : "Tìm thiết bị theo mã, tên, vị trí…"} className={cn(inputCls, "pl-9")} data-asset-search />
      </label>
      {open && rows?.length > 0 && (
        <ul className="absolute inset-x-0 z-40 mt-1 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {!results.length && <li className="px-3 py-3 text-sm text-slate-400">Không tìm thấy — ghi vị trí ở ô bên dưới</li>}
          {results.map((a) => (
            <li key={a.assetId}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(a); setQ(""); setOpen(false); }}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-slate-50">
                <span className="w-24 shrink-0 truncate text-xs font-semibold tabular-nums text-blue-700">{a.code}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-slate-800">{a.name}</span>
                  {a.location && <span className="block truncate text-xs text-slate-400">{a.location}</span>}
                </span>
                {a.openCount > 0 && <span className="shrink-0 text-[11px] text-red-600">{a.openCount} chưa xong</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
