// Vẽ bản đồ xưởng bằng SVG (dùng chung cho trang xem + trang sửa).
//   Lưới ô như Excel (tên cột A, B, C… + số dòng), ô tô (tường, cửa…), khu vực (chuyền in, phòng), chữ, thiết bị.
//   Xem: thiết bị tô màu theo sự cố (đỏ / vàng / xanh / xám), bấm thiết bị → onAssetClick.
//   Sửa (editable): báo ô dưới con trỏ qua onDown / onMove / onUp (kéo chọn vùng như Excel), kèm hình đang trỏ + nút kéo giãn.
import { useId, useMemo, useRef } from "react";
import { iconOf } from "./icons";
import { CELL, HEAD, PAINTS, TONES, colName } from "./mapModel";

const pad = 2; // lề trong của thiết bị

function AssetShape({ s, info, tone, onClick, focused, editable }) {
  const t = TONES[tone] || TONES.gray;
  const x = s.x * CELL + pad;
  const y = s.y * CELL + pad;
  const w = s.w * CELL - pad * 2;
  const h = s.h * CELL - pad * 2;
  const Icon = iconOf(info?.categoryIcon);
  const icon = Math.min(20, Math.max(10, Math.min(w, h) * 0.5));
  const tall = s.h >= 2;
  const label = info ? info.code : "?";
  const showText = w >= 40 || (tall && w >= 30);
  const fontSize = Math.min(11, Math.max(8, w / Math.max(4, label.length) * 1.5));
  return (
    <g data-shape={s.id} data-asset={s.assetId} data-tone={tone} onClick={onClick}
      style={{ cursor: onClick || editable ? "pointer" : "default" }}>
      <title>{info ? `${info.code} · ${info.name}${tone !== "edit" ? ` — ${t.label}` : ""}` : "Thiết bị không còn trong danh mục"}</title>
      {tone === "red" && <rect x={x - 2} y={y - 2} width={w + 4} height={h + 4} rx={6} fill="none" stroke={t.fill} strokeWidth={3} className="animate-pulse" />}
      {focused && <rect x={x - 5} y={y - 5} width={w + 10} height={h + 10} rx={8} fill="none" stroke="#2563eb" strokeWidth={3} strokeDasharray="6 3" className="animate-pulse" />}
      <rect x={x} y={y} width={w} height={h} rx={4} fill={t.fill} stroke={t.stroke} strokeWidth={1.5} />
      {tall ? (
        <>
          <Icon x={x + w / 2 - icon / 2} y={y + Math.max(2, h / 2 - icon + (showText ? 0 : icon / 2))} width={icon} height={icon} color={t.text} strokeWidth={2} />
          {showText && <text x={x + w / 2} y={y + h / 2 + fontSize + 2} textAnchor="middle" fontSize={fontSize} fontWeight={700} fill={t.text}>{label}</text>}
        </>
      ) : (
        <>
          <Icon x={x + 3} y={y + h / 2 - icon / 2} width={icon} height={icon} color={t.text} strokeWidth={2} />
          {showText && <text x={x + icon + 6} y={y + h / 2 + fontSize / 3} fontSize={fontSize} fontWeight={700} fill={t.text}>{label}</text>}
        </>
      )}
    </g>
  );
}

/**
 * @param cols, rows   kích thước lưới
 * @param runs         ô tô [[y, x, len, loại]]
 * @param shapes       khu vực / chữ / thiết bị
 * @param zoom         1 = 24 px / ô
 * @param assets       { [assetId]: { code, name, categoryIcon, tone, open } } — thiếu tone (trang sửa) → khung trắng
 * @param editable     trang sửa: nhận chuột / chạm để vẽ
 * @param selectedId   hình đang chọn (trang sửa)
 * @param focusId      assetId cần làm nổi (mở từ trang thiết bị)
 * @param preview      { x, y, w, h, color } vùng đang kéo
 * @param onDown / onMove / onUp  ({ x, y }, { shapeId, handle }, event)
 * @param onAssetClick (assetId, shape)  — trang xem
 */
export default function MapCanvas({
  cols, rows, runs, shapes, zoom = 1, assets = {}, editable, selectedId, focusId, preview,
  onDown, onMove, onUp, onAssetClick, showGrid = true,
}) {
  const gid = useId().replace(/:/g, "");
  const svg = useRef(null);
  const W = HEAD + cols * CELL;
  const H = HEAD + rows * CELL;
  const order = useMemo(() => {
    const rank = { zone: 0, label: 1, asset: 2 };
    return [...shapes].sort((a, b) => rank[a.kind] - rank[b.kind]);
  }, [shapes]);
  const selected = shapes.find((s) => s.id === selectedId);
  const headStep = zoom * CELL >= 16 ? 1 : zoom * CELL >= 8 ? 5 : 10; // thu nhỏ → chỉ ghi mỗi 5 / 10 cột

  const cellAt = (e) => {
    const el = svg.current;
    if (!el) return { x: 0, y: 0 };
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const p = pt.matrixTransform(el.getScreenCTM().inverse());
    return {
      x: Math.max(0, Math.min(cols - 1, Math.floor((p.x - HEAD) / CELL))),
      y: Math.max(0, Math.min(rows - 1, Math.floor((p.y - HEAD) / CELL))),
    };
  };
  const targetOf = (e) => {
    const handle = e.target.closest?.("[data-handle]")?.getAttribute("data-handle") || null;
    const shapeId = e.target.closest?.("[data-shape]")?.getAttribute("data-shape") || null;
    return { shapeId, handle };
  };
  const pointer = editable ? {
    onPointerDown: (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      svg.current?.setPointerCapture?.(e.pointerId);
      onDown?.(cellAt(e), targetOf(e), e);
    },
    onPointerMove: (e) => { if (e.buttons || e.pointerType === "touch") onMove?.(cellAt(e), e); },
    onPointerUp: (e) => { svg.current?.releasePointerCapture?.(e.pointerId); onUp?.(cellAt(e), e); },
  } : {};

  return (
    <svg ref={svg} width={W * zoom} height={H * zoom} viewBox={`0 0 ${W} ${H}`} className="block select-none"
      style={{ touchAction: editable ? "none" : "pan-x pan-y pinch-zoom", fontFamily: "Inter, Arial, sans-serif" }} {...pointer} data-map-canvas>
      <defs>
        <pattern id={`g${gid}`} width={CELL} height={CELL} patternUnits="userSpaceOnUse" x={HEAD} y={HEAD}>
          <path d={`M ${CELL} 0 L 0 0 0 ${CELL}`} fill="none" stroke="#e2e8f0" strokeWidth={1} />
        </pattern>
      </defs>
      {/* tên cột / số dòng như Excel */}
      <rect x={0} y={0} width={W} height={HEAD} fill="#f1f5f9" />
      <rect x={0} y={0} width={HEAD} height={H} fill="#f1f5f9" />
      {Array.from({ length: cols }, (_, i) => (i % headStep === 0 ? (
        <text key={`c${i}`} x={HEAD + i * CELL + CELL / 2} y={HEAD / 2 + 4} textAnchor="middle" fontSize={10} fill="#64748b">{colName(i)}</text>
      ) : null))}
      {Array.from({ length: rows }, (_, i) => (i % headStep === 0 ? (
        <text key={`r${i}`} x={HEAD / 2} y={HEAD + i * CELL + CELL / 2 + 4} textAnchor="middle" fontSize={10} fill="#64748b">{i + 1}</text>
      ) : null))}

      <g transform={`translate(${HEAD},${HEAD})`}>
        <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill="#ffffff" />
        {showGrid && <rect x={0} y={0} width={cols * CELL} height={rows * CELL} fill={`url(#g${gid})`} />}

        {/* khu vực (chuyền in, phòng…) */}
        {order.filter((s) => s.kind === "zone").map((s) => (
          <g key={s.id} data-shape={s.id} style={{ cursor: editable ? "move" : "default" }}>
            <rect x={s.x * CELL} y={s.y * CELL} width={s.w * CELL} height={s.h * CELL} fill={s.color || "#64748b"} fillOpacity={0.1}
              stroke={s.color || "#64748b"} strokeWidth={1.5} strokeDasharray="5 3" />
            {s.text && <text x={s.x * CELL + 5} y={s.y * CELL + 14} fontSize={12} fontWeight={700} fill={s.color || "#334155"}>{s.text}</text>}
          </g>
        ))}

        {/* ô tô: tường, cửa, cửa sổ, lối đi… */}
        {runs.map(([y, x, len, code]) => (
          <rect key={`${y}_${x}`} x={x * CELL} y={y * CELL} width={len * CELL} height={CELL} fill={PAINTS[code]?.color || "#94a3b8"} />
        ))}

        {/* chữ */}
        {order.filter((s) => s.kind === "label").map((s) => (
          <g key={s.id} data-shape={s.id} style={{ cursor: editable ? "move" : "default" }}>
            {editable && <rect x={s.x * CELL} y={s.y * CELL} width={s.w * CELL} height={s.h * CELL} fill="transparent" />}
            <text x={(s.x + s.w / 2) * CELL} y={(s.y + s.h / 2) * CELL + 5} textAnchor="middle" fontSize={Math.min(16, 11 + (s.h - 1) * 4)}
              fontWeight={600} fill={s.color || "#0f172a"}>{s.text}</text>
          </g>
        ))}

        {/* thiết bị */}
        {order.filter((s) => s.kind === "asset").map((s) => {
          const info = assets[s.assetId];
          const tone = editable ? "edit" : info?.tone || "gray";
          return (
            <AssetShape key={s.id} s={s} info={info} tone={tone} editable={editable} focused={focusId && focusId === s.assetId}
              onClick={!editable && onAssetClick ? () => onAssetClick(s.assetId, s) : undefined} />
          );
        })}

        {/* vùng đang kéo */}
        {preview && (
          <rect x={preview.x * CELL} y={preview.y * CELL} width={preview.w * CELL} height={preview.h * CELL}
            fill={preview.color || "#2563eb"} fillOpacity={0.25} stroke={preview.color || "#2563eb"} strokeWidth={2} strokeDasharray="4 2" pointerEvents="none" />
        )}

        {/* hình đang chọn + nút kéo giãn (góc dưới phải) */}
        {editable && selected && (
          <g pointerEvents="visiblePainted">
            <rect x={selected.x * CELL - 2} y={selected.y * CELL - 2} width={selected.w * CELL + 4} height={selected.h * CELL + 4}
              fill="none" stroke="#2563eb" strokeWidth={2} strokeDasharray="5 3" pointerEvents="none" />
            <rect data-shape={selected.id} data-handle="resize" x={(selected.x + selected.w) * CELL - 7} y={(selected.y + selected.h) * CELL - 7}
              width={14} height={14} rx={3} fill="#2563eb" stroke="#ffffff" strokeWidth={2} style={{ cursor: "nwse-resize" }} />
          </g>
        )}
      </g>
    </svg>
  );
}
