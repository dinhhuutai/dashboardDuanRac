// Trạng thái dùng chung của module 20 (không qua Redux): khởi động (vai trò, phòng / tổ, cấp duyệt), huy hiệu, danh bạ.
import { useSyncExternalStore } from "react";
import { hrApi } from "./api";

let snap = {
  boot: null,       // { me: { userId, fullName, isAdmin, isManager, scopeAll, deptIds, departmentId, teamId }, counts, departments, teams, steps, limits, now }
  bootError: null,
  counts: { toApprove: 0, toConfirm: 0, toReport: 0, returned: 0, unread: 0, lastNotificationId: 0 },
  dir: null,        // [{ id, name, msnv, avatar, departmentId, teamId, dept, team }]
};
const listeners = new Set();

export const hrStore = {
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

/** const counts = useHr((s) => s.counts) */
export function useHr(selector) {
  return useSyncExternalStore(hrStore.subscribe, () => selector(snap));
}

let bootPromise = null;
export function ensureBoot(force = false) {
  if (snap.boot && !force) return Promise.resolve(snap.boot);
  if (bootPromise) return bootPromise;
  bootPromise = hrApi.bootstrap()
    .then((b) => { hrStore.set({ boot: b, bootError: null, counts: b.counts || snap.counts }); return b; })
    .catch((e) => { hrStore.set({ bootError: e }); throw e; })
    .finally(() => { bootPromise = null; });
  return bootPromise;
}

let pulsing = false;
export async function refreshCounts() {
  if (pulsing) return;
  pulsing = true;
  try { hrStore.set({ counts: await hrApi.pulse() }); } catch { /* lần sau thử lại */ } finally { pulsing = false; }
}

let dirPromise = null;
export function ensureDirectory() {
  if (snap.dir) return Promise.resolve(snap.dir);
  if (!dirPromise) {
    dirPromise = hrApi.directory()
      .then((d) => { hrStore.set({ dir: d }); return d; })
      .finally(() => { dirPromise = null; });
  }
  return dirPromise;
}
