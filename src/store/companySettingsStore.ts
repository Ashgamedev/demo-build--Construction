import { create } from 'zustand';
import { db } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { setDocSafe as setDoc } from '../lib/firestoreSafe';
import { CompanySettings } from '../types';
import {
  DEFAULT_COMPANY_NAME,
  DEFAULT_COMPANY_ADDRESS,
  DEFAULT_COMPANY_PROPRIETOR,
  DEFAULT_COMPANY_PHONES,
  DEFAULT_COMPANY_GST,
  DEFAULT_COMPANY_EMAIL,
} from '../lib/companyDefaults';

interface CompanySettingsState {
  settings: CompanySettings | null;
  loading: boolean;
  error: string | null;
  fetchSettings: () => Promise<void>;
  updateSettings: (settings: CompanySettings) => Promise<void>;
}

// Used only as a fallback before the real settings/companyProfile document has
// loaded from Firestore. The live values are edited from Settings and stored
// there - this default is what a brand-new install sees.
//
// ⚠ fetchSettings() WRITES this into Firestore the first time it runs, so whatever
// is here becomes the client's permanent letterhead until someone edits Settings.
// It used to hold M P Industries' real Kottar address and phone number, carried in
// by the clone. Never put another client's details here - blank beats wrong.
const DEFAULT_SETTINGS: CompanySettings = {
  name: DEFAULT_COMPANY_NAME,
  address: DEFAULT_COMPANY_ADDRESS,
  proprietor: DEFAULT_COMPANY_PROPRIETOR,
  mobileNumbers: DEFAULT_COMPANY_PHONES,
  gstNumber: DEFAULT_COMPANY_GST,
  email: DEFAULT_COMPANY_EMAIL,
};

export const useCompanySettingsStore = create<CompanySettingsState>((set) => ({
  settings: null,
  loading: true,
  error: null,

  fetchSettings: async () => {
    set({ loading: true, error: null });
    try {
      const docRef = doc(db, 'settings', 'companyProfile');
      const docSnap = await getDoc(docRef);

      if (docSnap.exists()) {
        set({ settings: docSnap.data() as CompanySettings, loading: false });
      } else {
        // Initialize with default settings if none exist
        await setDoc(docRef, DEFAULT_SETTINGS);
        set({ settings: DEFAULT_SETTINGS, loading: false });
      }
    } catch (error: any) {
      console.error('Error fetching company settings:', error);
      set({ error: error.message, loading: false, settings: DEFAULT_SETTINGS });
    }
  },

  updateSettings: async (newSettings: CompanySettings) => {
    set({ loading: true, error: null });
    try {
      const docRef = doc(db, 'settings', 'companyProfile');
      await setDoc(docRef, newSettings);
      set({ settings: newSettings, loading: false });
    } catch (error: any) {
      console.error('Error updating company settings:', error);
      set({ error: error.message, loading: false });
      throw new Error(`Could not save company settings: ${error?.message || error}`);
    }
  }
}));
