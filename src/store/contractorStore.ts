import { create } from 'zustand';
import { db } from '../lib/firebase';
import { collection, query, where, getDocs, onSnapshot, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { setDocSafe as setDoc, updateDocSafe as updateDoc, stripUndefined } from '../lib/firestoreSafe';
import { currentActor, replacedExpenseFields } from '../lib/audit';
import { ContractorAssignment, ContractorActivity, ContractorPayment, Expense } from '../types';

interface ContractorState {
  assignments: ContractorAssignment[];
  activities: ContractorActivity[];
  payments: ContractorPayment[];
  loading: boolean;
  error: string | null;
  /** All contractor assignments company-wide, live - used for the Finance overview's pending total. */
  allAssignments: ContractorAssignment[];
  subscribeAllAssignments: () => () => void;
  /** True once every contract has arrived (the site's cost waits for it). */
  allAssignmentsLoaded: boolean;
  fetchProjectContractors: (projectId: string) => Promise<void>;
  /** One-off, cross-project fetch for a single workforce member's contractor history. Does not touch the shared per-project state above. */
  fetchWorkforceHistory: (workforceId: string) => Promise<{
    assignments: ContractorAssignment[];
    payments: ContractorPayment[];
    activities: ContractorActivity[];
  }>;
  createAssignment: (assignment: ContractorAssignment) => Promise<void>;
  updateAssignment: (id: string, updates: Partial<ContractorAssignment>) => Promise<void>;
  addActivity: (activity: ContractorActivity) => Promise<void>;
  /** Writes the payment, its Finance expense and the contract total together. */
  /** `replaces`: a loose expense this payment re-records - voided in the same write. */
  addPayment: (payment: ContractorPayment, contractorName: string, replaces?: Expense) => Promise<void>;
  voidContractorPayment: (expense: Expense, reason: string) => Promise<void>;
}

export const useContractorStore = create<ContractorState>((set, get) => ({
  assignments: [],
  activities: [],
  payments: [],
  allAssignments: [],
  allAssignmentsLoaded: false,
  loading: false,
  error: null,

  subscribeAllAssignments: () => {
    const unsubscribe = onSnapshot(
      collection(db, 'contractorAssignments'),
      (snapshot) => {
        set({ allAssignments: snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as ContractorAssignment[], allAssignmentsLoaded: true });
      },
      (error) => console.error('Error subscribing to all contractor assignments:', error)
    );
    return unsubscribe;
  },

  fetchProjectContractors: async (projectId: string) => {
    set({ loading: true, error: null });
    try {
      // 1. Fetch Assignments
      const assignQ = query(collection(db, 'contractorAssignments'), where('projectId', '==', projectId));
      const assignSnap = await getDocs(assignQ);
      const assignments = assignSnap.docs.map((d: any) => ({ id: d.id, ...d.data() } as ContractorAssignment));

      // 2. Fetch Activities
      const actQ = query(collection(db, 'contractorActivities'), where('projectId', '==', projectId));
      const actSnap = await getDocs(actQ);
      const activities = actSnap.docs.map((d: any) => ({ id: d.id, ...d.data() } as ContractorActivity));

      // 3. Fetch Payments
      const payQ = query(collection(db, 'contractorPayments'), where('projectId', '==', projectId));
      const paySnap = await getDocs(payQ);
      const payments = paySnap.docs.map((d: any) => ({ id: d.id, ...d.data() } as ContractorPayment));

      set({ assignments, activities, payments, loading: false });
    } catch (error: any) {
      console.error('Error fetching contractor data:', error);
      set({ error: error.message, loading: false });
    }
  },

  fetchWorkforceHistory: async (workforceId: string) => {
    const [assignSnap, paySnap, actSnap] = await Promise.all([
      getDocs(query(collection(db, 'contractorAssignments'), where('workforceId', '==', workforceId))),
      getDocs(query(collection(db, 'contractorPayments'), where('workforceId', '==', workforceId))),
      getDocs(query(collection(db, 'contractorActivities'), where('workforceId', '==', workforceId))),
    ]);
    return {
      assignments: assignSnap.docs.map((d: any) => ({ id: d.id, ...d.data() } as ContractorAssignment)),
      payments: paySnap.docs.map((d: any) => ({ id: d.id, ...d.data() } as ContractorPayment)),
      activities: actSnap.docs.map((d: any) => ({ id: d.id, ...d.data() } as ContractorActivity)),
    };
  },

  createAssignment: async (assignment: ContractorAssignment) => {
    set({ loading: true, error: null });
    try {
      await setDoc(doc(db, 'contractorAssignments', assignment.id), assignment);
      set(state => ({
        assignments: [...state.assignments, assignment],
        loading: false
      }));
    } catch (error: any) {
      console.error('Error creating assignment:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  updateAssignment: async (id: string, updates: Partial<ContractorAssignment>) => {
    set({ loading: true, error: null });
    try {
      await updateDoc(doc(db, 'contractorAssignments', id), updates);
      set(state => ({
        assignments: state.assignments.map(a => a.id === id ? { ...a, ...updates } : a),
        loading: false
      }));
    } catch (error: any) {
      console.error('Error updating assignment:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  addActivity: async (activity: ContractorActivity) => {
    set({ loading: true, error: null });
    try {
      await setDoc(doc(db, 'contractorActivities', activity.id), activity);

      // If progress added, update the assignment
      if (activity.progressAdded > 0) {
        const assignment = get().assignments.find(a => a.id === activity.assignmentId);
        if (assignment) {
          const newProgress = Math.min(100, assignment.progressPercentage + activity.progressAdded);
          await get().updateAssignment(assignment.id, { progressPercentage: newProgress });
        }
      }

      set(state => ({
        activities: [...state.activities, activity],
        loading: false
      }));
    } catch (error: any) {
      console.error('Error adding activity:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  /**
   * ONE payment to a contractor = the payment, the Expense that puts it in
   * Finance, and the contract's total paid - written together in a transaction.
   *
   * Before 31 Oct 2026 only the payment and the total were written, so money paid
   * to contractors never reached Finance: the dashboard, a site's expenses and its
   * profit all left it out. The total is read from the server inside the
   * transaction (it was the screen's copy, which a second device could have moved).
   */
  addPayment: async (payment: ContractorPayment, contractorName: string, replaces?: Expense) => {
    set({ loading: true, error: null });
    try {
      const actor = currentActor();
      const assignmentRef = doc(db, 'contractorAssignments', payment.assignmentId);
      const expenseRef = doc(collection(db, 'expenses'));
      const saved: ContractorPayment = { ...payment, expenseId: expenseRef.id };
      let newTotalPaid = 0;

      await runTransaction(db, async (tx) => {
        const snap = await tx.get(assignmentRef);
        if (!snap.exists()) throw new Error('This contract no longer exists. Reload the page and try again.');
        newTotalPaid = (snap.data().totalPaid || 0) + payment.amount;

        tx.set(doc(db, 'contractorPayments', payment.id), stripUndefined(saved));
        tx.set(expenseRef, stripUndefined({
          category: 'Labour/Contractor',
          description: `Paid ${contractorName}${payment.notes ? ' - ' + payment.notes : ''}`,
          amount: payment.amount,
          date: payment.date,
          payeeType: 'workforce',
          payeeId: payment.workforceId,
          payeeName: contractorName,
          paidBy: payment.paymentMode === 'cash' ? 'Company cash' : payment.paymentMode === 'UPI' ? 'Company UPI' : 'Company bank',
          paymentMethod: payment.paymentMode,
          referenceNumber: payment.referenceNumber,
          projectId: payment.projectId,
          stageId: payment.stageId,
          contractorPaymentId: payment.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: actor.id,
          createdByName: actor.name,
          updatedBy: actor.id,
          updatedByName: actor.name,
        }));
        tx.update(assignmentRef, { totalPaid: newTotalPaid });
        if (replaces) tx.update(doc(db, 'expenses', replaces.id), replacedExpenseFields(replaces, actor));
      });

      set(state => ({
        payments: [...state.payments, saved],
        assignments: state.assignments.map(a => a.id === payment.assignmentId ? { ...a, totalPaid: newTotalPaid } : a),
        loading: false
      }));
    } catch (error: any) {
      console.error('Error adding payment:', error);
      set({ error: error.message, loading: false });
      throw error;
    }
  },

  /**
   * Cancel one contractor payment, from its Expense on the money screen.
   * The payment, the expense and the contract's total paid change together, so
   * Settlements can never say "paid" while Finance says it was not.
   *
   * Deepthi's version (31 Oct 2026) deletes the expense. This system cancels money
   * by VOIDING - the line stays, struck through, with who cancelled it and why -
   * so the expense is voided here and only the contract-side payment is removed.
   */
  voidContractorPayment: async (expense: Expense, reason: string) => {
    const paymentId = expense.contractorPaymentId;
    if (!paymentId) throw new Error('This expense is not a contractor payment.');
    await runTransaction(db, async (tx) => {
      const payRef = doc(db, 'contractorPayments', paymentId);
      const paySnap = await tx.get(payRef);
      const assignmentId = paySnap.exists() ? paySnap.data().assignmentId : undefined;
      const assignmentRef = assignmentId ? doc(db, 'contractorAssignments', assignmentId) : null;
      const aSnap = assignmentRef ? await tx.get(assignmentRef) : null;

      if (assignmentRef && aSnap?.exists()) {
        tx.update(assignmentRef, { totalPaid: Math.max(0, (aSnap.data().totalPaid || 0) - expense.amount) });
      }
      if (paySnap.exists()) tx.delete(payRef);
      const actor = currentActor();
      tx.update(doc(db, 'expenses', expense.id), {
        voided: true,
        voidReason: reason.trim(),
        voidedAt: Date.now(),
        voidedBy: actor.id,
        voidedByName: actor.name,
        originalAmount: expense.originalAmount ?? expense.amount,
        amount: 0,
        updatedAt: serverTimestamp(),
        updatedBy: actor.id,
        updatedByName: actor.name,
      });
    });
    set(state => ({
      payments: state.payments.filter(p => p.id !== paymentId),
      assignments: state.assignments.map(a =>
        state.payments.some(p => p.id === paymentId && p.assignmentId === a.id)
          ? { ...a, totalPaid: Math.max(0, a.totalPaid - expense.amount) }
          : a),
    }));
  }
}));
