// Trạng thái dùng chung của module 19 (không qua Redux): khởi động (vai trò, loại sự cố, nhóm xử lý, cấu hình tệp), huy hiệu, danh bạ.
import { useSyncExternalStore } from "react";
import { scApi } from "./api";

let snap = {
  boot: null,       // { me: { userId, fullName, isAdmin, isHandler, teamIds, leadTeamIds }, counts, categories, teams, departments, sla, files, now }
  bootError: null,
  counts: { unassigned: 0, mine: 0, overdue: 0, toConfirm: 0, myReportsOpen: 0, unread: 0, lastNotificationId: 0 },
  dir: null,        // [{ id, name, msnv, avatar, dept }]
};
const listeners = new Set();

export const scStore = {
  get: () => snap,
  set(patch) {
    snap = { ...snap, ...patch };
    listeners.forEach((l) => l());
  },
  subscribe(l) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

/** const counts = useSc((s) => s.counts) — selector trả về giá trị có sẵn trong snap */
export function useSc(selector) {
  return useSyncExternalStore(scStore.subscribe, () => selector(snap));
}

let bootPromise = null;
export function ensureBoot(force = false) {
  if (snap.boot && !force) return Promise.resolve(snap.boot);
  if (bootPromise) return bootPromise;
  bootPromise = scApi.bootstrap()
    .then((b) => { scStore.set({ boot: b, bootError: null, counts: b.counts || snap.counts }); return b; })
    .catch((e) => { scStore.set({ bootError: e }); throw e; })
    .finally(() => { bootPromise = null; });
  return bootPromise;
}

let pulsing = false;
export async function refreshCounts() {
  if (pulsing) return;
  pulsing = true;
  try { scStore.set({ counts: await scApi.pulse() }); } catch { /* lần sau thử lại */ } finally { pulsing = false; }
}

let dirPromise = null;
export function ensureDirectory() {
  if (snap.dir) return Promise.resolve(snap.dir);
  if (!dirPromise) {
    dirPromise = scApi.directory()
      .then((d) => { scStore.set({ dir: d }); return d; })
      .finally(() => { dirPromise = null; });
  }
  return dirPromise;
}
