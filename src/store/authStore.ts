import { create } from 'zustand';
import { auth, db, USING_EMULATORS } from '../lib/firebase';
import { onAuthStateChanged, User as FirebaseUser, signOut, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';
import { setDocSafe as setDoc } from '../lib/firestoreSafe';
import { User } from '../types';

// Dev-only automatic sign-in, so the app opens straight into the CRM without a
// login screen. Only ever runs against the local emulators (see lib/firebase.ts),
// where accounts are fake and no real credentials exist.
//
// SHARED PROJECT (18 Sep 2026): the old shortcut - sign in anonymously and make
// yourself owner - is gone. The rules now refuse any login without this client's
// label, and refuse self-created owner profiles. Instead `npm run seed` creates a
// real emulator login with the label and an owner profile, and dev signs in as it.
//
// DEMO: never used - USING_EMULATORS is false in the demo (src/lib/firebase.ts), and the
// demo's own auth stand-in (src/demo/auth.ts) signs in as the owner by itself.
export const DEV_AUTOLOGIN = USING_EMULATORS;
export const DEV_OWNER_EMAIL = 'vasanth@thiranbuilders.demo';
export const DEV_OWNER_PASSWORD = 'demo';

// React StrictMode runs effects twice; without this guard initialize() would
// register two auth listeners and resolve the profile twice (suspected cause of
// the two first-load console errors noted as T12).
let initializeStarted = false;

interface AuthState {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  loading: boolean;
  initialized: boolean;
  /** Set when a real Firebase account signed in but has neither an existing
   *  profile nor a matching invite - see initialize(). The UI should show a
   *  "no account set up for you" message and sign them back out, never grant
   *  access by default. */
  noProfileError: boolean;
  /** Signed in, but the account could not be READ (no signal, server not answering) - the real
   *  error text. Never the same as "no account": telling someone on a site with weak signal
   *  that he has no account sends him to the owner for nothing (found 26 Nov 2026). */
  profileError: string | null;
  /** Read the account again after a profileError (the Try again button). */
  retryProfile: () => void;
  setUser: (user: User | null) => void;
  initialize: () => void;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  firebaseUser: null,
  loading: true,
  initialized: false,
  noProfileError: false,
  profileError: null,
  setUser: (user) => set({ user }),
  retryProfile: () => {
    const current = auth.currentUser;
    if (!current) return;
    set({ loading: true, profileError: null });
    resolveProfile(current, 0);
  },

  initialize: () => {
    if (initializeStarted) return;
    initializeStarted = true;
    try {
      if (DEV_AUTOLOGIN && !auth.currentUser) {
        signInWithEmailAndPassword(auth, DEV_OWNER_EMAIL, DEV_OWNER_PASSWORD).catch((err) => {
          console.error(
            `[dev autologin] Could not sign in as ${DEV_OWNER_EMAIL}: ${err.code} - ${err.message}. ` +
            'Start the emulator with `npm run emulators`, then create the dev login with `npm run seed`.'
          );
          set({ loading: false, initialized: true });
        });
      }

      onAuthStateChanged(auth, (firebaseUser) => {
        if (firebaseUser) {
          // The same person again (the saved sign-in restored, then a fresh sign-in finishing):
          // keep the app as it is. Switching to "loading" here took the whole app down and
          // rebuilt it - every page and every database listener - and those rebuilds made page
          // loads wait 10 s on the database (9 stalls in 36 loads, 26 Nov 2026).
          const now = useAuthStore.getState();
          if (now.user && now.firebaseUser?.uid === firebaseUser.uid) {
            set({ firebaseUser });
            return;
          }
          set({ loading: true, profileError: null });
          resolveProfile(firebaseUser, 0);
        } else {
          set({ user: null, firebaseUser: null, loading: false, initialized: true, noProfileError: false, profileError: null });
        }
      });
    } catch (e) {
      console.error('Firebase initialization error:', e);
      set({ loading: false, initialized: true });
    }
  },

  logout: async () => {
    try {
      await signOut(auth);
      set({ user: null, firebaseUser: null, noProfileError: false });
    } catch (error) {
      // Never swallow this one. If sign-out fails, the session is STILL LIVE
      // while the person believes they are signed out - on a shared site phone
      // that is a real problem, not a cosmetic one. Re-thrown so the caller can
      // put the real message on screen (checklist C1).
      console.error('Logout error:', error);
      throw error;
    }
  },
}));

/**
 * Load the signed-in person's CRM account (users/{uid}), or turn a supervisor invite into one.
 *
 * A read that fails because the database cannot be reached ('unavailable' / "client is offline")
 * is tried again - three more times, three seconds apart - and then reported as what it is,
 * with the real error and a Try again button. Only a read that SUCCEEDS and finds nothing means
 * "no account". (26 Nov 2026: a slow first connection showed "no CRM account is set up".)
 */
const RETRIES = 3;
async function resolveProfile(firebaseUser: FirebaseUser, attempt: number): Promise<void> {
  const set = useAuthStore.setState;
  try {
    const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
    if (userDoc.exists()) {
      const userData = userDoc.data() as Omit<User, 'id'>;
      set({
        user: { id: userDoc.id, ...userData },
        firebaseUser,
        loading: false,
        initialized: true,
        noProfileError: false,
      });
      return;
    }

    // No profile yet for a real account: only proceed if an owner
    // explicitly invited this email as a supervisor. Anyone else
    // gets no access at all - there is no default role anymore.
    const email = (firebaseUser.email || '').toLowerCase();
    const inviteDoc = email ? await getDoc(doc(db, 'supervisorInvites', email)) : null;

    if (inviteDoc?.exists()) {
      const invite = inviteDoc.data();
      const newUser: Omit<User, 'id'> = {
        email,
        name: invite.workforceName || firebaseUser.displayName || email,
        role: 'supervisor',
        linkedWorkforceId: invite.workforceId,
        createdAt: Date.now(),
      };
      await setDoc(doc(db, 'users', firebaseUser.uid), newUser);
      await deleteDoc(doc(db, 'supervisorInvites', email));
      set({
        user: { id: firebaseUser.uid, ...newUser },
        firebaseUser,
        loading: false,
        initialized: true,
        noProfileError: false,
      });
      return;
    }

    console.error(`No CRM account or invite found for ${email || firebaseUser.uid}. Signing out.`);
    await signOut(auth);
    set({ user: null, firebaseUser: null, loading: false, initialized: true, noProfileError: true });
  } catch (error: any) {
    const message = error?.message || String(error);
    const unreachable = error?.code === 'unavailable' || /offline|unavailable|network/i.test(message);
    if (unreachable && attempt < RETRIES) {
      setTimeout(() => {
        if (auth.currentUser?.uid === firebaseUser.uid) resolveProfile(firebaseUser, attempt + 1);
      }, 3000);
      return;
    }
    console.error('Error resolving user profile:', error);
    set({ user: null, firebaseUser, loading: false, initialized: true, noProfileError: false, profileError: message });
  }
}
