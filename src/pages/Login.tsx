import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAuthStore, DEV_AUTOLOGIN, DEV_OWNER_EMAIL, DEV_OWNER_PASSWORD } from '../store/authStore';
import { Loader2 } from 'lucide-react';
import { useBrand } from '../lib/brand';
import { BrandMark } from '../components/BrandMark';

export function Login() {
  const brand = useBrand();
  // In local dev (emulator only) the form is pre-filled with the seeded owner login.
  const [email, setEmail] = useState(DEV_AUTOLOGIN ? DEV_OWNER_EMAIL : '');
  const [password, setPassword] = useState(DEV_AUTOLOGIN ? DEV_OWNER_PASSWORD : '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const { user, initialize, initialized, noProfileError, profileError, retryProfile } = useAuthStore();
  // Where the person was going when they were sent here (Layout passes it). A link
  // to a site's Money tab opened signed-out used to land on the Dashboard after
  // signing in (found 18 Nov 2026).
  const from = (location.state as { from?: { pathname?: string; search?: string } } | null)?.from;
  const target = from?.pathname && from.pathname !== '/login' ? from.pathname + (from.search || '') : '/';

  // Someone already signed in has no business on the login screen — send them in.
  // This also covers dev mode, where sign-in happens automatically in the background.
  useEffect(() => {
    if (!initialized) initialize();
  }, [initialized, initialize]);

  useEffect(() => {
    if (user) navigate(target, { replace: true });
  }, [user, navigate, target]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      // Use real Firebase Authentication
      await signInWithEmailAndPassword(auth, email, password);
      
      // The onAuthStateChanged listener in authStore will handle the state update
      navigate(target, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Failed to login');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <BrandMark className="h-24 w-24" textClassName="text-3xl" />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
          {brand.name}
        </h2>
        <p className="mt-2 text-center text-sm text-gray-600">
          Sign in to your account
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-gray-100">
          <form className="space-y-6" onSubmit={handleSubmit}>
            {error && (
              <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm border border-red-100">
                {error}
              </div>
            )}
            {profileError && (
              <div className="bg-amber-50 text-amber-900 p-3 rounded-md text-sm border border-amber-200" role="alert" data-testid="login-profile-error">
                You are signed in, but your account could not be loaded - the database did not answer.
                Check the internet signal, then try again.
                <span className="block mt-1 text-xs text-amber-800">{profileError}</span>
                <button
                  type="button"
                  onClick={retryProfile}
                  className="mt-2 inline-flex min-h-[40px] items-center rounded-md bg-amber-600 px-3 text-sm font-medium text-white hover:bg-amber-700"
                >
                  Try again
                </button>
              </div>
            )}
            {noProfileError && (
              <div className="bg-amber-50 text-amber-800 p-3 rounded-md text-sm border border-amber-100">
                That sign-in worked, but no CRM account is set up for it. Ask the owner to invite you, or check you used the right email.
              </div>
            )}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700">
                Email address
              </label>
              <div className="mt-1">
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-brand-500 focus:border-brand-500 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                Password
              </label>
              <div className="mt-1">
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm placeholder-gray-400 focus:outline-none focus:ring-brand-500 focus:border-brand-500 sm:text-sm"
                />
              </div>
            </div>

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-brand-500 hover:bg-brand-600 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-brand-500 disabled:opacity-50 transition-colors"
              >
                {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Sign in'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
