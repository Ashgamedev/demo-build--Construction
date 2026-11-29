/**
 * The money-filter MODEL — types, defaults and the matcher hook.
 *
 * Split out of `components/MoneyFilters.tsx` on 11 Sep 2026 so the component
 * file exports a component and nothing else (react-refresh/only-export-components).
 * Same split as FMR's `lib/categories.ts` + `components/category.tsx`.
 */
import { useMemo } from 'react';
import { useWorkforceStore } from '../store/workforceStore';
import type { Workforce, Expense, CustomerPayment } from '../types';
import { dayStartTs, dayEndTs } from './dateRange';

/**
 * ONE coherent money-filter system, shared by Payments and Reports so they
 * behave identically. The filters are synced, not bolted on (see the user's
 * feedback, 8 Sep 2026):
 *   - Type (income/expense) decides which Who-groups and whether Category apply.
 *   - Who is a cascade: pick a GROUP (Coolie/Staff, Contractor, Shop/Vendor,
 *     Customer), then the person — so it scales to 40 people without a giant list.
 *   - Income is "received from" a Customer; Expense is "paid to" a worker/shop/
 *     contractor. They are never mixed in one list.
 *   - Category is an EXPENSE thing and is hidden for income.
 */

export type MoneyType = 'all' | 'income' | 'expense';
export type WhoGroup = '' | 'coolie' | 'contractor' | 'vendor' | 'customer';
export type DatePreset = 'all' | 'week' | 'month' | 'year' | 'custom';

export interface MoneyFilterState {
  type: MoneyType;
  preset: DatePreset;
  from: string;
  to: string;
  whoGroup: WhoGroup;
  partyId: string;   // specific person within the group
  category: string;  // expense category
}

export const emptyMoneyFilters: MoneyFilterState = {
  type: 'all', preset: 'all', from: '', to: '', whoGroup: '', partyId: '', category: '',
};

export const isContractor = (w: Workforce) => w.type === 'Contractor' || w.type === 'Subcontractor';
export const isCoolieStaff = (w: Workforce) => !isContractor(w);

/** Which who-groups make sense for the chosen type. */
export function groupsForType(type: MoneyType): { value: WhoGroup; label: string }[] {
  const payees: { value: WhoGroup; label: string }[] = [
    { value: 'coolie', label: 'Coolie / Staff' },
    { value: 'contractor', label: 'Contractor' },
    { value: 'vendor', label: 'Shop / Vendor' },
  ];
  const customer = { value: 'customer' as WhoGroup, label: 'Customer' };
  if (type === 'income') return [customer];
  if (type === 'expense') return payees;
  return [...payees, customer];
}

/**
 * The matcher — turns a filter state into predicates the screens run over their
 * raw payments/expenses. Site is applied separately (the global SiteFilter).
 */
export function useMoneyMatcher(f: MoneyFilterState) {
  const { workforce } = useWorkforceStore();

  return useMemo(() => {
    const coolieIds = new Set(workforce.filter(isCoolieStaff).map((w) => w.id));
    const contractorIds = new Set(workforce.filter(isContractor).map((w) => w.id));
    const startTs = dayStartTs(f.from);
    const endTs = dayEndTs(f.to);
    const inRange = (d: number) => d >= startTs && d <= endTs;

    const incomeWhoOk = (p: CustomerPayment) => {
      if (f.partyId) return p.customerId === f.partyId;
      if (f.whoGroup === '' || f.whoGroup === 'customer') return true;
      return false; // income is never "from" a worker/vendor/contractor
    };
    const expenseWhoOk = (e: Expense) => {
      if (f.partyId) return e.payeeId === f.partyId;
      switch (f.whoGroup) {
        case '': return true;
        case 'coolie': return !!e.payeeId && coolieIds.has(e.payeeId);
        case 'contractor': return !!e.payeeId && contractorIds.has(e.payeeId);
        case 'vendor': return e.payeeType === 'vendor' || (!!e.payeeId && !coolieIds.has(e.payeeId) && !contractorIds.has(e.payeeId) && e.payeeType !== 'workforce');
        case 'customer': return false; // customers are never paid an expense
        default: return true;
      }
    };

    return {
      matchIncome: (p: CustomerPayment) => f.type !== 'expense' && inRange(p.date) && incomeWhoOk(p),
      matchExpense: (e: Expense) =>
        f.type !== 'income' && inRange(e.date) && expenseWhoOk(e) && (!f.category || e.category === f.category),
    };
  }, [workforce, f]);
}
