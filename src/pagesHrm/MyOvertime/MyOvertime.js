// Tăng ca của tôi: các lần được chọn đích danh trên phiếu tăng ca theo tháng — giờ kế hoạch / thực tế, vắng, trạng thái phiếu.
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import config from "~/config";
import { EmptyState, ErrorBox, CardListSkeleton, Refreshing, cn } from "~/pagesForm/shared/ui";
import { errorMessage, hrApi } from "../shared/api";
import { addDays, fmtDay, fmtNum, planCode, todayYmd } from "../shared/meta";
import { KpiTile, Page, StatusChip } from "../shared/components";

const R = config.routes;
const monthStart = (ymd) => `${ymd.slice(0, 7)}-01`;
const monthEnd = (ymd) => addDays(monthStart(addDays(monthStart(ymd), 32)), -1);

export default function MyOvertime() {
  const [month, setMonth] = useState(() => monthStart(todayYmd()));
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const seq = useRef(0);

  useEffect(() => {
    const my = ++seq.current;
    setLoading(true);
    hrApi.myOvertime({ from: month, to: monthEnd(month) })
      .then((d) => { if (my === seq.current) { setData(d); setError(null); } })
      .catch((e) => { if (my === seq.current) setError(errorMessage(e)); })
      .finally(() => { if (my === seq.current) setLoading(false); });
  }, [month]);

  const byDay = useMemo(() => {
    const m = new Map();
    for (const r of data?.rows || []) {
      if (!m.has(r.workDate)) m.set(r.workDate, []);
      m.get(r.workDate).push(r);
    }
    return [...m.entries()];
  }, [data]);
  const [y, mo] = month.split("-");

  return (
    <Page>
      <div className="mb-3 flex items-center gap-2">
        <h1 className="flex-1 text-xl font-bold text-slate-900 sm:text-2xl">Tăng ca của tôi</h1>
        <div className="flex items-center rounded-lg border border-slate-200 bg-white">
          <button type="button" onClick={() => setMonth(monthStart(addDays(month, -1)))} className="p-2 text-slate-600 hover:bg-slate-50" aria-label="Tháng trước"><ChevronLeft className="h-4 w-4" /></button>
          <span className="min-w-[96px] text-center text-sm font-semibold tabular-nums text-slate-800" data-month>Tháng {Number(mo)}/{y}</span>
          <button type="button" onClick={() => setMonth(monthStart(addDays(month, 32)))} className="p-2 text-slate-600 hover:bg-slate-50" aria-label="Tháng sau"><ChevronRight className="h-4 w-4" /></button>
        </div>
      </div>
      {error && <ErrorBox message={error} />}
      {!data && !error && <CardListSkeleton rows={4} />}
      {data && (
        <Refreshing active={loading}>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <KpiTile label="Tổng giờ tăng ca" value={fmtNum(data.totals.hours)} icon={Clock} tone="violet" />
            <KpiTile label="Số ngày" value={data.totals.days} icon={CalendarDays} tone="blue" />
          </div>
          <p className="mb-3 text-xs text-slate-500">Tính phiếu đã duyệt: đã báo thực hiện → giờ thực tế, chưa báo → giờ kế hoạch. Phiếu đang chờ duyệt hiện để bạn biết, chưa cộng vào tổng.</p>
          {!byDay.length ? (
            <EmptyState icon={CalendarDays} title="Tháng này bạn chưa có lịch tăng ca">Khi tổ trưởng chọn bạn trong phiếu tăng ca, lịch sẽ hiện ở đây.</EmptyState>
          ) : (
            <div className="space-y-2" data-my-ot>
              {byDay.map(([day, rows]) => (
                <div key={day} className="rounded-xl border border-slate-200 bg-white">
                  <p className={cn("border-b border-slate-100 px-3 py-2 text-sm font-semibold", day === todayYmd() ? "text-blue-700" : "text-slate-800")}>{fmtDay(day)}{day === todayYmd() && " · hôm nay"}</p>
                  {rows.map((r) => {
                    const absent = r.isActual && r.attended === false;
                    return (
                      <Link key={r.workerId} to={`${R.hrOtView}/${r.planId}`} className="flex items-start gap-3 px-3 py-2.5 hover:bg-slate-50" data-my-row>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-slate-800">{r.itemCode || r.jobDesc}{r.itemCode && r.jobDesc && <span className="font-normal text-slate-500"> · {r.jobDesc}</span>}</p>
                          <p className="text-xs text-slate-500">{r.isActual && r.actualStart ? `${r.actualStart} – ${r.actualEnd}` : `${r.startTime} – ${r.endTime}`} · {r.teamName || r.departmentName} · {planCode(r.planId)}</p>
                        </div>
                        <div className="text-right">
                          <p className={cn("text-sm font-bold tabular-nums", absent ? "text-red-600" : "text-slate-900")}>
                            {absent ? "Vắng" : `${fmtNum(r.hours)} giờ`}
                          </p>
                          <StatusChip status={r.status} />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </Refreshing>
      )}
    </Page>
  );
}
