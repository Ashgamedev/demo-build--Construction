import { useEffect, useMemo } from 'react';
import { useAgreementStore } from '../../store/agreementStore';
import { useCustomerBillStore } from '../../store/customerBillStore';
import { useFinanceStore } from '../../store/financeStore';
import { stageDues, type StageDue } from '../../lib/customerBill';

/** What each work stage of a site brings in, from its live agreements (lib: stageDues). */
export function useStageDues(projectId: string): { ready: boolean; duesOf: (stageId: string) => StageDue[] } {
  const { bills, loading: billsLoading, subscribeCustomerBills } = useCustomerBillStore();
  const { payments, loading: moneyLoading, subscribeFinance } = useFinanceStore();
  const { agreements, versions, subscribeAgreements, fetchVersions } = useAgreementStore();
  useEffect(() => {
    const unsubs = [subscribeCustomerBills(), subscribeFinance(), subscribeAgreements()];
    return () => unsubs.forEach((u) => u());
  }, [subscribeCustomerBills, subscribeFinance, subscribeAgreements]);
  const mine = useMemo(() => agreements.filter((a) => a.projectId === projectId && a.status !== 'Cancelled'), [agreements, projectId]);
  useEffect(() => { mine.forEach((a) => { fetchVersions(a.id); }); }, [mine, fetchVersions]);
  const lines = useMemo(
    () => mine.flatMap((a) => (versions[a.id]?.[0]?.paymentSchedule || []).map((line) => ({ agreementId: a.id, line }))),
    [mine, versions],
  );
  return {
    ready: !billsLoading && !moneyLoading,
    duesOf: (stageId) => stageDues(stageId, lines, bills, payments.filter((p) => p.projectId === projectId)),
  };
}
