// Cài đặt (admin module 19): nhóm xử lý + thành viên (trưởng nhóm nhận thông báo sự cố mới), loại sự cố → nhóm nhận mặc định.
// Thêm người vào nhóm = người đó thành "người xử lý" (thấy mọi sự cố, ghi hộ, nhận / xử lý sự cố của nhóm).
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { Crown, Pencil, Plus, Users } from "lucide-react";
import config from "~/config";
import { Button, Field, Modal, Toggle, cn, inputCls, toast } from "~/pagesForm/shared/ui";
import { errorMessage, scApi } from "../shared/api";
import { ensureBoot, useSc } from "../shared/store";
import { CATEGORY_ICONS } from "../shared/icons";
import { Avatar, CategoryIcon, Page, PersonPicker, Pills } from "../shared/components";

const R = config.routes;
const COLORS = ["#2563eb", "#0891b2", "#7c3aed", "#ea580c", "#ca8a04", "#0284c7", "#16a34a", "#dc2626", "#db2777", "#64748b"];

function ColorPick({ value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {COLORS.map((c) => (
        <button key={c} type="button" onClick={() => onChange(c)} aria-label={c} aria-pressed={value === c}
          className={cn("h-7 w-7 rounded-full ring-offset-2 transition", value === c && "ring-2 ring-slate-800")} style={{ background: c }} />
      ))}
    </div>
  );
}

function TeamForm({ team, onClose }) {
  const [v, setV] = useState(() => ({
    name: team?.name || "", description: team?.description || "", color: team?.color || COLORS[0], isActive: team ? !!team.isActive : true,
    sortOrder: team?.sortOrder || 0,
    members: (team?.members || []).map((m) => ({ userId: m.userId, name: m.name, avatar: m.avatar, isLead: !!m.isLead })),
  }));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!v.name.trim()) return toast.error("Nhập tên nhóm");
    setBusy(true);
    try {
      await scApi.saveTeam(team?.teamId, { ...v, members: v.members.map((m) => ({ userId: m.userId, isLead: m.isLead })) });
      await ensureBoot(true);
      toast.success("Đã lưu nhóm");
      onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={busy ? undefined : onClose} title={team ? "Sửa nhóm xử lý" : "Thêm nhóm xử lý"} size="lg"
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button><Button onClick={save} loading={busy} data-team-save>Lưu</Button></>}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Tên nhóm" required><input className={inputCls} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={100} data-field="team-name" /></Field>
          <Field label="Mô tả"><input className={inputCls} value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} maxLength={500} placeholder="Xử lý những gì" /></Field>
        </div>
        <Field label="Màu"><ColorPick value={v.color} onChange={(c) => setV({ ...v, color: c })} /></Field>
        <Field label={`Thành viên (${v.members.length})`} hint="Trưởng nhóm nhận thông báo khi có sự cố mới (nhóm chưa có trưởng → cả nhóm nhận)">
          <PersonPicker excludeIds={v.members.map((m) => m.userId)} placeholder="Thêm người vào nhóm…"
            onPick={(u) => setV((x) => ({ ...x, members: [...x.members, { userId: u.id, name: u.name, avatar: u.avatar, isLead: false }] }))} />
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200" data-team-members>
            {!v.members.length && <li className="px-3 py-3 text-sm text-slate-400">Chưa có thành viên</li>}
            {v.members.map((m) => (
              <li key={m.userId} className="flex items-center gap-2.5 px-3 py-2">
                <Avatar name={m.name} src={m.avatar} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-800">{m.name}</span>
                <button type="button" onClick={() => setV((x) => ({ ...x, members: x.members.map((y) => (y.userId === m.userId ? { ...y, isLead: !y.isLead } : y)) }))}
                  className={cn("inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium", m.isLead ? "bg-amber-100 text-amber-800" : "text-slate-400 hover:bg-slate-100")}>
                  <Crown className="h-3.5 w-3.5" /> Trưởng nhóm
                </button>
                <button type="button" onClick={() => setV((x) => ({ ...x, members: x.members.filter((y) => y.userId !== m.userId) }))}
                  className="rounded-md px-2 py-1 text-xs text-slate-400 hover:bg-red-50 hover:text-red-600">Bỏ</button>
              </li>
            ))}
          </ul>
        </Field>
        <Toggle checked={v.isActive} onChange={(x) => setV({ ...v, isActive: x })} label="Đang hoạt động" hint="Tắt = không nhận sự cố mới (sự cố cũ giữ nguyên)" />
      </div>
    </Modal>
  );
}

function CategoryForm({ category, teams, onClose }) {
  const [v, setV] = useState(() => ({
    name: category?.name || "", icon: category?.icon || "help", color: category?.color || COLORS[0],
    defaultTeamId: category?.defaultTeamId ? String(category.defaultTeamId) : "", sortOrder: category?.sortOrder || 0,
    isActive: category ? !!category.isActive : true,
  }));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!v.name.trim()) return toast.error("Nhập tên loại sự cố");
    setBusy(true);
    try {
      await scApi.saveCategory(category?.categoryId, { ...v, defaultTeamId: v.defaultTeamId ? Number(v.defaultTeamId) : null, sortOrder: Number(v.sortOrder) || 0 });
      await ensureBoot(true);
      toast.success("Đã lưu loại sự cố");
      onClose();
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Modal open onClose={busy ? undefined : onClose} title={category ? "Sửa loại sự cố" : "Thêm loại sự cố"}
      footer={<><Button variant="secondary" onClick={onClose} disabled={busy}>Huỷ</Button><Button onClick={save} loading={busy}>Lưu</Button></>}>
      <div className="space-y-3">
        <Field label="Tên loại" required><input className={inputCls} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} maxLength={100} /></Field>
        <Field label="Biểu tượng">
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(CATEGORY_ICONS).map((k) => (
              <button key={k} type="button" onClick={() => setV({ ...v, icon: k })} aria-pressed={v.icon === k} title={k}
                className={cn("rounded-lg p-0.5", v.icon === k ? "ring-2 ring-blue-600" : "")}>
                <CategoryIcon icon={k} color={v.color} />
              </button>
            ))}
          </div>
        </Field>
        <Field label="Màu"><ColorPick value={v.color} onChange={(c) => setV({ ...v, color: c })} /></Field>
        <div className="grid grid-cols-[1fr_100px] gap-3">
          <Field label="Nhóm gợi ý" hint="Chỉ gợi ý ở form báo sự cố — người báo tự chọn, không tự gắn">
            <select className={inputCls} value={v.defaultTeamId} onChange={(e) => setV({ ...v, defaultTeamId: e.target.value })}>
              <option value="">— Không gợi ý —</option>
              {teams.map((t) => <option key={t.teamId} value={t.teamId}>{t.name}</option>)}
            </select>
          </Field>
          <Field label="Thứ tự"><input type="number" className={inputCls} value={v.sortOrder} onChange={(e) => setV({ ...v, sortOrder: e.target.value })} /></Field>
        </div>
        <Toggle checked={v.isActive} onChange={(x) => setV({ ...v, isActive: x })} label="Đang dùng" hint="Tắt = ẩn khỏi form báo sự cố" />
      </div>
    </Modal>
  );
}

export default function Settings() {
  const boot = useSc((s) => s.boot);
  const [tab, setTab] = useState("teams");
  const [editTeam, setEditTeam] = useState(null);
  const [editCat, setEditCat] = useState(null);
  if (!boot.me.isAdmin) return <Navigate to={R.incident} replace />;
  const teams = boot.teams;
  const teamName = (id) => teams.find((t) => t.teamId === id)?.name;

  return (
    <Page className="space-y-3">
      <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">Cài đặt</h1>
      <Pills value={tab} onChange={setTab} items={[["teams", "Nhóm xử lý", teams.length], ["categories", "Loại sự cố", boot.categories.length]]} />

      {tab === "teams" && (
        <>
          <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600" data-role-help>
            <p><b>Ai xử lý sự cố?</b> Người được thêm vào nhóm dưới đây = <b>người xử lý</b>: thấy mọi sự cố, ghi hộ sự cố báo qua Zalo / điện thoại, nhận và xử lý sự cố của nhóm mình.</p>
            <p><b>Trưởng nhóm</b> nhận thông báo khi có sự cố mới gửi tới nhóm; sự cố người báo để <b>"Không rõ"</b> thì trưởng của mọi nhóm đều nhận (nhóm chưa có trưởng → cả nhóm).</p>
            <p><b>Admin của module</b> (trang chủ → Phân quyền) xem và xử lý được mọi sự cố của mọi nhóm, và vào được trang Cài đặt này. Nhân viên còn lại chỉ báo sự cố và xem sự cố mình báo.</p>
          </div>
          <div className="space-y-2" data-teams>
            {teams.map((t) => (
              <div key={t.teamId} className={cn("rounded-xl border border-slate-200 bg-white p-3 sm:p-4", !t.isActive && "opacity-60")}>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: t.color || "#64748b" }} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{t.name}{!t.isActive && <span className="ml-2 text-xs font-normal text-slate-400">Đã tắt</span>}</span>
                    {t.description && <span className="block truncate text-xs text-slate-500">{t.description}</span>}
                  </span>
                  <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditTeam(t)}>Sửa</Button>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {!t.members.length && <span className="inline-flex items-center gap-1 text-xs text-amber-700"><Users className="h-3.5 w-3.5" /> Chưa có thành viên — sự cố của nhóm sẽ không ai nhận thông báo</span>}
                  {t.members.map((m) => (
                    <span key={m.userId} className={cn("inline-flex items-center gap-1.5 rounded-full py-0.5 pl-0.5 pr-2 text-xs", m.isLead ? "bg-amber-50 text-amber-900" : "bg-slate-100 text-slate-700")}>
                      <Avatar name={m.name} src={m.avatar} size={20} />{m.name}{m.isLead && <Crown className="h-3 w-3" />}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <Button icon={Plus} variant="secondary" onClick={() => setEditTeam({})}>Thêm nhóm</Button>
        </>
      )}

      {tab === "categories" && (
        <>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {boot.categories.map((c) => (
              <div key={c.categoryId} className={cn("flex items-center gap-3 px-3 py-2.5", !c.isActive && "opacity-50")}>
                <CategoryIcon icon={c.icon} color={c.color} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-slate-900">{c.name}</span>
                  <span className="block truncate text-xs text-slate-500">Gợi ý: {teamName(c.defaultTeamId) || "không"}{!c.isActive && " · đã ẩn"}</span>
                </span>
                <Button variant="ghost" size="sm" icon={Pencil} onClick={() => setEditCat(c)}>Sửa</Button>
              </div>
            ))}
          </div>
          <Button icon={Plus} variant="secondary" onClick={() => setEditCat({})}>Thêm loại sự cố</Button>
        </>
      )}

      {editTeam && <TeamForm team={editTeam.teamId ? editTeam : null} onClose={() => setEditTeam(null)} />}
      {editCat && <CategoryForm category={editCat.categoryId ? editCat : null} teams={teams.filter((t) => t.isActive)} onClose={() => setEditCat(null)} />}
    </Page>
  );
}
