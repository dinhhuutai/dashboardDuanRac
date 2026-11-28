// Hộp "Thêm / sửa thiết bị" (người xử lý + admin)
import { useState } from "react";
import { Button, Field, Modal, Toggle, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "./api";
import { useSc } from "./store";
import { forgetAssets } from "./AssetPicker";

export default function AssetForm({ asset, onClose, onSaved }) {
  const boot = useSc((s) => s.boot);
  const [v, setV] = useState(() => ({
    code: asset?.code || "", name: asset?.name || "", categoryId: asset?.categoryId ? String(asset.categoryId) : "",
    location: asset?.location || "", departmentId: asset?.departmentId ? String(asset.departmentId) : "",
    teamId: asset?.teamId ? String(asset.teamId) : "", note: asset?.note || "", isActive: asset ? !!asset.isActive : true,
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setV((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const category = boot.categories.find((c) => String(c.categoryId) === v.categoryId);
  const autoTeam = boot.teams.find((t) => t.teamId === category?.defaultTeamId);

  const save = async () => {
    if (!v.code.trim()) return toast.error("Nhập mã thiết bị");
    if (!v.name.trim()) return toast.error("Nhập tên thiết bị");
    setBusy(true);
    try {
      const body = {
        ...v, categoryId: v.categoryId ? Number(v.categoryId) : null, departmentId: v.departmentId ? Number(v.departmentId) : null,
        teamId: v.teamId ? Number(v.teamId) : null,
      };
      const r = asset ? await scApi.updateAsset(asset.assetId, body) : await scApi.createAsset(body);
      forgetAssets();
      toast.success(asset ? "Đã lưu thiết bị" : "Đã thêm thiết bị");
      onSaved?.(r.assetId);
      onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };

  return (
    <Modal open onClose={busy ? undefined : onClose} title={asset ? "Sửa thiết bị" : "Thêm thiết bị"} size="lg"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button><Button onClick={save} loading={busy} data-asset-save>Lưu</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Mã thiết bị" required hint="In trên tem QR. Chữ, số, dấu - _ . /">
          <input className={cn(inputCls, "uppercase")} value={v.code} onChange={set("code")} maxLength={50} placeholder="vd: MAYIN-T2-01" data-field="asset-code" />
        </Field>
        <Field label="Tên thiết bị" required>
          <input className={inputCls} value={v.name} onChange={set("name")} maxLength={200} placeholder="vd: Máy in HP tầng 2" data-field="asset-name" />
        </Field>
        <Field label="Loại">
          <select className={inputCls} value={v.categoryId} onChange={set("categoryId")}>
            <option value="">— Chọn loại —</option>
            {boot.categories.filter((c) => c.isActive || String(c.categoryId) === v.categoryId).map((c) => <option key={c.categoryId} value={c.categoryId}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Vị trí">
          <input className={inputCls} value={v.location} onChange={set("location")} maxLength={200} placeholder="vd: Xưởng in · tầng 2 · chuyền 5" />
        </Field>
        <Field label="Phòng ban quản lý">
          <select className={inputCls} value={v.departmentId} onChange={set("departmentId")}>
            <option value="">—</option>
            {boot.departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
          </select>
        </Field>
        <Field label="Nhóm gợi ý" hint="Gợi ý khi báo sự cố cho thiết bị này — người báo vẫn tự chọn">
          <select className={inputCls} value={v.teamId} onChange={set("teamId")}>
            <option value="">{autoTeam ? `Theo loại: ${autoTeam.name}` : "Không gợi ý"}</option>
            {boot.teams.filter((t) => t.isActive || String(t.teamId) === v.teamId).map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
          </select>
        </Field>
        <Field label="Ghi chú" className="sm:col-span-2">
          <textarea className={cn(inputCls, "resize-y")} rows={2} value={v.note} onChange={set("note")} maxLength={2000} placeholder="Model, số serial, ngày mua, nhà cung cấp…" />
        </Field>
        <div className="sm:col-span-2">
          <Toggle checked={v.isActive} onChange={(x) => setV((s) => ({ ...s, isActive: x }))} label="Đang sử dụng" hint="Tắt = ngừng sử dụng (giữ lịch sử sự cố, không chọn được khi báo mới)" />
        </div>
      </div>
    </Modal>
  );
}
