import { create } from 'zustand';
import { db } from '../lib/firebase';
import { doc, getDoc } from 'firebase/firestore';
import { setDocSafe as setDoc } from '../lib/firestoreSafe';
import { CompanySettings } from '../types';
import { DEFAULT_COMPANY_NAME, DEFAULT_COMPANY_ADDRESS, DEFAULT_COMPANY_PHONE } from '../lib/companyDefaults';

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
const DEFAULT_SETTINGS: CompanySettings = {
  name: DEFAULT_COMPANY_NAME,
  address: DEFAULT_COMPANY_ADDRESS,
  proprietor: 'S. Manikanda Prabhu',
  mobileNumbers: DEFAULT_COMPANY_PHONE,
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
      // MERGE, not overwrite. The Settings form carries only the handful of
      // fields it shows, so a plain write deleted everything else on the
      // document - the saved measurement-column library among them, which the
      // live profile is holding right now. Pressing Save should change what the
      // form shows and touch nothing else.
      await setDoc(docRef, newSettings, { merge: true });
      set(state => ({ settings: { ...(state.settings || {}), ...newSettings }, loading: false }));
    } catch (error: any) {
      console.error('Error updating company settings:', error);
      set({ error: error.message, loading: false });
      throw new Error('Failed to update company settings');
    }
  }
}));
