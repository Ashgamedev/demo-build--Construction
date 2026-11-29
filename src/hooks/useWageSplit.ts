/**
 * Which sites each wage payment paid (lib/wageSplit.ts), for any screen that shows
 * money by site. One hook, so the Payments list, the site's Money tab, the Finance
 * dashboard and the worker's page all cut a wage payment the same way.
 *
 * `subscribe: true` loads what the split needs (every attendance day, every wage
 * payment, the workforce, the pay-backs). Pass it only on a page that does not load
 * attendance for a narrower date range itself - the attendance store keeps ONE set
 * of records, and the split must be worked out over all of them.
 */
import { useEffect, useMemo } from 'react';
import { useAttendanceStore } from '../store/attendanceStore';
import { useWorkforceStore } from '../store/workforceStore';
import { usePayBackStore } from '../store/payBackStore';
import { buildWageSplit, type PaymentSplit } from '../lib/wageSplit';

export function useWageSplit(opts: { subscribe?: boolean } = {}): { split: Map<string, PaymentSplit>; ready: boolean } {
  const records = useAttendanceStore((s) => s.records);
  const wagePayments = useAttendanceStore((s) => s.wagePayments);
  const attendanceLoading = useAttendanceStore((s) => s.loading);
  const wagePaymentsLoaded = useAttendanceStore((s) => s.wagePaymentsLoaded);
  const workforce = useWorkforceStore((s) => s.workforce);
  const workforceLoading = useWorkforceStore((s) => s.loading);
  const payBacks = usePayBackStore((s) => s.payBacks);
  const payBacksLoading = usePayBackStore((s) => s.loading);
  const subscribe = !!opts.subscribe;

  useEffect(() => {
    if (!subscribe) return;
    const unsubs = [
      useAttendanceStore.getState().subscribeByDateRange(0, Date.now() + 86400000),
      useAttendanceStore.getState().subscribeWagePayments(),
      useWorkforceStore.getState().subscribeWorkforce(),
      usePayBackStore.getState().subscribe(),
    ];
    return () => unsubs.forEach((u) => typeof u === 'function' && u());
  }, [subscribe]);

  const split = useMemo(
    () => buildWageSplit({ workforce, attendance: records, wagePayments, payBacks }),
    [workforce, records, wagePayments, payBacks],
  );
  return { split, ready: !attendanceLoading && wagePaymentsLoaded && !workforceLoading && !payBacksLoading };
}
