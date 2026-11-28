// Tem QR thiết bị: QR chứa đường dẫn báo sự cố cho đúng thiết bị (…/incident/new?asset=<mã>) — quét bằng camera điện thoại
// là mở form báo sự cố đã điền sẵn thiết bị (chưa đăng nhập thì đăng nhập trước). qr-code-styling có sẵn trong package, tải lười.
import { useEffect, useRef } from "react";
import config from "~/config";

const R = config.routes;
export const assetQrUrl = (code) => `${window.location.origin}${R.incidentNew}?asset=${encodeURIComponent(code)}`;

const loadLib = () => import("qr-code-styling").then((m) => m.default || m);
const make = (QR, data, size) => new QR({
  width: size, height: size, type: "svg", data, margin: 0,
  qrOptions: { errorCorrectionLevel: "M" },
  dotsOptions: { type: "square", color: "#0f172a" },
  backgroundOptions: { color: "#ffffff" },
});

/** Hiện QR (SVG) trong trang */
export function QrCode({ code, size = 160, className }) {
  const ref = useRef(null);
  useEffect(() => {
    let alive = true;
    loadLib().then((QR) => {
      if (!alive || !ref.current) return;
      ref.current.innerHTML = "";
      make(QR, assetQrUrl(code), size).append(ref.current);
    }).catch(() => {});
    return () => { alive = false; };
  }, [code, size]);
  return <div ref={ref} className={className} style={{ width: size, height: size }} aria-label={`Mã QR thiết bị ${code}`} />;
}

const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * In tem QR (mỗi tem 6 × 7,5 cm: QR + mã + tên + vị trí + "Quét để báo sự cố") — mở cửa sổ in của trình duyệt.
 * @param assets [{ code, name, location }]
 */
export async function printLabels(assets) {
  const w = window.open("", "_blank");
  if (!w) throw new Error("Trình duyệt chặn cửa sổ in — cho phép cửa sổ bật lên rồi thử lại");
  w.document.write("<p style='font-family:sans-serif'>Đang tạo tem…</p>");
  const QR = await loadLib();
  const svgs = [];
  for (const a of assets) {
    const blob = await make(QR, assetQrUrl(a.code), 300).getRawData("svg");
    svgs.push(await blob.text());
  }
  const labels = assets.map((a, i) => `
    <div class="label">
      <div class="qr">${svgs[i]}</div>
      <div class="code">${esc(a.code)}</div>
      <div class="name">${esc(a.name)}</div>
      ${a.location ? `<div class="loc">${esc(a.location)}</div>` : ""}
      <div class="hint">Quét mã để báo sự cố</div>
    </div>`).join("");
  w.document.open();
  w.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Tem QR thiết bị</title>
    <style>
      @page { size: A4; margin: 10mm; }
      body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #0f172a; }
      .grid { display: flex; flex-wrap: wrap; gap: 4mm; }
      .label { width: 60mm; height: 75mm; box-sizing: border-box; border: 0.3mm dashed #94a3b8; border-radius: 2mm; padding: 3mm;
               display: flex; flex-direction: column; align-items: center; text-align: center; break-inside: avoid; page-break-inside: avoid; }
      .qr svg { width: 40mm; height: 40mm; display: block; }
      .code { margin-top: 2mm; font-size: 14pt; font-weight: 700; letter-spacing: 0.3mm; }
      .name { font-size: 10pt; line-height: 1.2; max-height: 2.4em; overflow: hidden; }
      .loc { font-size: 8pt; color: #475569; margin-top: 0.5mm; }
      .hint { margin-top: auto; font-size: 8pt; color: #1d4ed8; font-weight: 700; }
    </style></head><body><div class="grid">${labels}</div>
    <script>window.onload = function () { setTimeout(function () { window.print(); }, 200); };${"</"}script></body></html>`);
  w.document.close();
}
