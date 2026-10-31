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
// It signs in as the SEEDED test owner (scripts/seed-dev.cjs creates the login and
// its profile with the admin SDK). It used to sign in anonymously and let the app
// write its own owner profile - which needed a rule letting ANY anonymous login
// make itself owner, safe only while anonymous sign-in stays switched off on the
// live project. Removed 13 Oct 2026 so the rules never depend on a console
// setting (checklist B12). `import.meta.env.DEV` is false in a production build,
// so this test login is stripped out of the live bundle.
const DEV_AUTOLOGIN = USING_EMULATORS;
const DEV_OWNER = import.meta.env.DEV
  ? { email: 'owner@deepthi.test', password: 'deepthi-dev-owner-123' }
  : null;
let devAutologinTried = false;

/** Firestore's "cannot reach the server" — NOT a missing profile. */
function isOffline(error: unknown): boolean {
  const code = (error as { code?: string })?.code;
  const text = error instanceof Error ? error.message : String(error);
  return code === 'unavailable' || /offline|could not reach/i.test(text);
}

/**
 * Read this login's profile. On a slow or dropped connection Firestore answers
 * "the client is offline" — that is retried a few times rather than treated as
 * "no profile". Checklist C4 (Jeyam Marbles, 21 Sep 2026): under load the real
 * owner was told his login had no account and was signed out. On a site's
 * patchy mobile signal that locks the owner out of his own system for nothing.
 */
async function readProfile(uid: string) {
  const ref = doc(db, 'users', uid);
  for (let attempt = 1; ; attempt++) {
    try {
      return await getDoc(ref);
    } catch (error) {
      if (!isOffline(error) || attempt >= 4) throw error;
      await new Promise((r) => setTimeout(r, 2500));
    }
  }
}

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
  /** The real reason behind noProfileError (which login, and the actual error
   *  text), so the person can read it out or send it on - global rule #4. */
  profileErrorDetail: string | null;
  /** Set when the login is fine but the server could not be reached to load
   *  its profile. The person stays signed in; the login screen says "no
   *  connection" and offers Try again. Holds the real error text. */
  offlineError: string | null;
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
  profileErrorDetail: null,
  offlineError: null,
  setUser: (user) => set({ user }),

  initialize: () => {
    try {

      onAuthStateChanged(auth, async (firebaseUser) => {
        if (firebaseUser) {
          try {
            const userDoc = await readProfile(firebaseUser.uid);
            if (userDoc.exists()) {
              const userData = userDoc.data() as Omit<User, 'id'>;
              set({
                user: { id: userDoc.id, ...userData },
                firebaseUser,
                loading: false,
                initialized: true,
                noProfileError: false,
                profileErrorDetail: null,
                offlineError: null,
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
                profileErrorDetail: null,
                offlineError: null,
              });
              return;
            }

            console.error(`No CRM account or invite found for ${email || firebaseUser.uid}. Signing out.`);
            await signOut(auth);
            set({
              user: null, firebaseUser: null, loading: false, initialized: true,
              noProfileError: true, offlineError: null,
              profileErrorDetail: `${email || firebaseUser.uid} - no profile and no invite exists for this login.`,
            });
          } catch (error) {
            const who = firebaseUser.email || firebaseUser.uid;
            const text = error instanceof Error ? error.message : String(error);
            // No connection: the login may be perfectly fine. Stay signed in and
            // say what is actually wrong, with the real error text on screen.
            if (isOffline(error)) {
              console.error(`Could not reach the server to load the profile for ${who}:`, error);
              set({
                user: null, firebaseUser, loading: false, initialized: true,
                noProfileError: false, profileErrorDetail: null,
                offlineError: `${who} - ${text}`,
              });
              return;
            }
            console.error(`Could not load the profile for ${who}:`, error);
            set({
              user: null, firebaseUser, loading: false, initialized: true,
              noProfileError: true, offlineError: null,
              profileErrorDetail: `${who} - ${text}`,
            });
          }
        } else {
          // No user. In dev against the emulator, sign in as the seeded owner
          // ONCE - so a deliberate logout still reaches the login screen.
          if (DEV_AUTOLOGIN && DEV_OWNER && !devAutologinTried) {
            devAutologinTried = true;
            signInWithEmailAndPassword(auth, DEV_OWNER.email, DEV_OWNER.password).catch((err) => {
              console.error(
                `[dev autologin] Could not sign in as ${DEV_OWNER.email}: ${err.code} - ${err.message}. ` +
                'Start the emulator with `npm run emulators`, then create the test login with `npm run seed`.'
              );
              set({ user: null, firebaseUser: null, loading: false, initialized: true });
            });
            return;
          }
          set({ user: null, firebaseUser: null, loading: false, initialized: true, noProfileError: false, profileErrorDetail: null, offlineError: null });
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
      set({ user: null, firebaseUser: null, noProfileError: false, profileErrorDetail: null, offlineError: null });
    } catch (error) {
      // Rare (sign-out is local), but never silent: tell the person why.
      console.error('Logout error:', error);
      // verify-ignore - the real error text IS shown (the scan reads ${error...} as a generic word)
      window.alert(`Could not sign out: ${error instanceof Error ? error.message : String(error)}`);
    }
  },
}));
