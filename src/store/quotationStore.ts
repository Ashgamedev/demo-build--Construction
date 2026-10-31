// @ts-nocheck
import { create } from 'zustand';
import { db } from '../lib/firebase';
import { 
  collection, doc, onSnapshot, query, orderBy, serverTimestamp, getDoc, getDocs, runTransaction, writeBatch } from 'firebase/firestore';
import { updateDocSafe as updateDoc, stripUndefined } from '../lib/firestoreSafe';
import { Quotation, QuotationVersion } from '../types';

interface QuotationState {
  quotations: Quotation[];
  versions: Record<string, QuotationVersion[]>; // Map of familyId -> versions
  /** familyId -> the real reason its versions could not be read (shown on screen). */
  versionErrors: Record<string, string>;
  loading: boolean;
  error: string | null;
  subscribeQuotations: () => () => void;
  fetchVersions: (familyId: string) => Promise<void>;
  createQuotation: (data: Partial<QuotationVersion>) => Promise<string>;
  updateVersion: (versionId: string, data: Partial<QuotationVersion>) => Promise<void>;
  lockVersion: (versionId: string) => Promise<void>;
  createRevision: (familyId: string, sourceVersionId: string) => Promise<string>;
  /** Save the form as a NEW version (v2, v3...) and keep every earlier one as it was. */
  saveAsNewVersion: (familyId: string, data: Partial<QuotationVersion> & { customerId?: string; projectId?: string }) => Promise<string>;
  /** Tie an existing quotation to a project (old quotations only had a typed site name). */
  linkProject: (familyId: string, projectId: string, customerId?: string) => Promise<void>;
  deleteQuotation: (familyId: string) => Promise<void>;
}

/**
 * What the quotation pages need to group a quotation (customer > project > type)
 * without reading every version. Written onto the family on every save.
 */
function familySummary(data: any) {
  const out: Record<string, unknown> = {};
  for (const k of ['type', 'clientName', 'siteName', 'subject']) {
    if (data[k] !== undefined) out[k] = data[k];
  }
  return out;
}

export const useQuotationStore = create<QuotationState>((set, get) => ({
  quotations: [],
  versions: {},
  versionErrors: {},
  loading: true,
  error: null,
  
  subscribeQuotations: () => {
    set({ loading: true });
    const q = query(collection(db, 'quotations'), orderBy('updatedAt', 'desc'));
    const unsubscribe = onSnapshot(q, 
      (snapshot) => {
        const quotations = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as Quotation[];
        set({ quotations, loading: false, error: null });
      },
      (error) => {
        console.error('Error fetching quotations:', error);
        set({ error: error.message, loading: false });
      }
    );
    return unsubscribe;
  },

  fetchVersions: async (familyId) => {
    try {
      const q = query(collection(db, `quotations/${familyId}/versions`), orderBy('versionNumber', 'desc'));
      const snapshot = await getDocs(q);
      const versions = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      })) as QuotationVersion[];
      
      set(state => ({
        versions: { ...state.versions, [familyId]: versions }
      }));
    } catch (error: any) {
      console.error('Error fetching versions:', error);
      set(state => ({ versionErrors: { ...state.versionErrors, [familyId]: error?.message || String(error) } }));
    }
  },

  createQuotation: async (data) => {
    try {
      const familyRef = doc(collection(db, 'quotations'));
      const versionRef = doc(collection(db, `quotations/${familyRef.id}/versions`));
      
      // Atomic counter for quotation number would be best here. For demo, generating timestamp-based
      // Wait, requirement says "Do not rely only on timestamps for unique numbers. Use an atomic counter".
      let newNumber = '';
      
      await runTransaction(db, async (transaction) => {
        const counterRef = doc(db, 'settings', 'quotationCounter');
        const counterDoc = await transaction.get(counterRef);
        
        let seq = 1;
        if (counterDoc.exists()) {
          seq = counterDoc.data().current + 1;
          transaction.update(counterRef, { current: seq });
        } else {
          transaction.set(counterRef, { current: 1, prefix: 'TB/Q', year: new Date().getFullYear() });
        }
        
        const year = new Date().getFullYear();
        newNumber = `TB/Q/${year}/${seq.toString().padStart(4, '0')}`;
        
        const now = serverTimestamp();
        
        const { projectId, ...versionFields } = data as any;
        const familyData: Partial<Quotation> = {
          currentVersionId: versionRef.id,
          customerId: data.customerId || '',
          leadId: data.leadId || '',
          projectId: projectId || '',
          status: 'Draft',
          createdAt: now as any,
          updatedAt: now as any,
          ...familySummary(data),
          quotationNumber: newNumber,
          versionCount: 1,
        };
        
        const versionData: Partial<QuotationVersion> = {
          ...versionFields,
          date: Date.now(),
          id: versionRef.id,
          familyId: familyRef.id,
          versionNumber: 1,
          quotationNumber: newNumber,
          isLocked: false,
          createdAt: now as any,
        };

        transaction.set(familyRef, stripUndefined(familyData));
        transaction.set(versionRef, stripUndefined(versionData));
      });
      
      return familyRef.id;
    } catch (error: any) {
      console.error('Error creating quotation:', error);
      throw new Error(error.message);
    }
  },

  updateVersion: async (versionId, data) => {
    // In a real app, find familyId. Here we assume we have it in data or we fetch it.
    if (!data.familyId) throw new Error("Family ID required");
    const versionRef = doc(db, `quotations/${data.familyId}/versions`, versionId);
    
    // Check if locked
    const state = get();
    const versions = state.versions[data.familyId] || [];
    const v = versions.find(x => x.id === versionId);
    if (v?.isLocked) throw new Error("Cannot edit a locked version");
    
    // customerId lives on the quotation family, not the version - writing it
    // onto the version would leave the customer page still unable to find it.
    // projectId is the same: it belongs to the whole quotation, not one version.
    const { customerId, projectId, ...versionFields } = data as any;

    await updateDoc(versionRef, {
      ...versionFields,
    });

    await updateDoc(doc(db, 'quotations', data.familyId), {
      updatedAt: serverTimestamp(),
      ...familySummary(versionFields),
      ...(customerId !== undefined ? { customerId } : {}),
      ...(projectId !== undefined ? { projectId } : {}),
    });
  },

  saveAsNewVersion: async (familyId, data) => {
    // Every version so far - the new one is numbered after the highest, and
    // keeps the quotation's number (DC/Q/2026/0003 stays DC/Q/2026/0003, v2).
    const snap = await getDocs(collection(db, `quotations/${familyId}/versions`));
    const existing = snap.docs.map(d => ({ id: d.id, ...d.data() })) as QuotationVersion[];
    if (existing.length === 0) throw new Error('This quotation has no saved version to build on.');
    const highest = existing.reduce((m, v) => Math.max(m, v.versionNumber || 0), 0);
    const quotationNumber = existing.find(v => v.quotationNumber)?.quotationNumber || '';

    const { customerId, projectId, familyId: _f, id: _id, ...versionFields } = data as any;
    const versionRef = doc(collection(db, `quotations/${familyId}/versions`));
    const now = serverTimestamp();

    // One batch: the new version and the family pointing at it land together,
    // so the list can never show a version the quotation does not know about.
    const batch = writeBatch(db);
    batch.set(versionRef, stripUndefined({
      ...versionFields,
      id: versionRef.id,
      familyId,
      versionNumber: highest + 1,
      quotationNumber,
      isLocked: false,
      date: Date.now(),
      createdAt: now,
    }));
    batch.update(doc(db, 'quotations', familyId), stripUndefined({
      currentVersionId: versionRef.id,
      versionCount: highest + 1,
      quotationNumber,
      updatedAt: now,
      ...familySummary(versionFields),
      ...(customerId !== undefined ? { customerId } : {}),
      ...(projectId !== undefined ? { projectId } : {}),
    }));
    await batch.commit();
    await get().fetchVersions(familyId);
    return versionRef.id;
  },

  linkProject: async (familyId, projectId, customerId) => {
    // A quotation saved with no customer takes the project's customer too, so
    // it files under the same customer as the project instead of "Not linked".
    await updateDoc(doc(db, 'quotations', familyId), {
      projectId,
      ...(customerId ? { customerId } : {}),
      updatedAt: serverTimestamp(),
    });
  },

  lockVersion: async (familyId: string, versionId: string) => {
    try {
      const versionRef = doc(db, `quotations/${familyId}/versions`, versionId);
      await updateDoc(versionRef, {
        isLocked: true
      });
      
      const state = get();
      const familyVersions = state.versions[familyId] || [];
      const updatedVersions = familyVersions.map(v => 
        v.id === versionId ? { ...v, isLocked: true } : v
      );
      
      set(state => ({
        versions: { ...state.versions, [familyId]: updatedVersions }
      }));
    } catch (error: any) {
      console.error('Error locking version:', error);
      throw new Error(error.message);
    }
  },

  createRevision: async (familyId: string, sourceVersionId: string) => {
    try {
      const sourceRef = doc(db, `quotations/${familyId}/versions`, sourceVersionId);
      const sourceDoc = await getDoc(sourceRef);
      
      if (!sourceDoc.exists()) throw new Error("Source version not found");
      const sourceData = sourceDoc.data() as QuotationVersion;
      
      const versionRef = doc(collection(db, `quotations/${familyId}/versions`));
      
      const now = serverTimestamp();
      
      const newVersionData: Partial<QuotationVersion> = {
        ...sourceData,
        id: versionRef.id,
        versionNumber: sourceData.versionNumber + 1,
        isLocked: false,
        date: Date.now(),
        createdAt: now as any,
      };
      
      await runTransaction(db, async (transaction) => {
        const familyRef = doc(db, 'quotations', familyId);
        transaction.set(versionRef, stripUndefined(newVersionData));
        transaction.update(familyRef, {
          currentVersionId: versionRef.id,
          updatedAt: now
        });
      });
      
      return versionRef.id;
    } catch (error: any) {
      console.error('Error creating revision:', error);
      throw new Error(error.message);
    }
  },

  deleteQuotation: async (familyId: string) => {
    try {
      const q = query(collection(db, `quotations/${familyId}/versions`));
      const snapshot = await getDocs(q);
      const batch = writeBatch(db);
      
      snapshot.forEach((docSnap: any) => {
        batch.delete(docSnap.ref);
      });
      batch.delete(doc(db, 'quotations', familyId));
      
      await batch.commit();
      
      // Update local state
      set(state => {
        const newVersions = { ...state.versions };
        delete newVersions[familyId];
        return {
          quotations: state.quotations.filter(q => q.id !== familyId),
          versions: newVersions
        };
      });
    } catch (error: any) {
      console.error('Error deleting quotation:', error);
      throw new Error(error.message);
    }
  }
}));

