import { DEFAULT_COMPANY_NAME } from '../lib/companyDefaults';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { useAuthStore } from '../store/authStore';
import { Loader2 } from 'lucide-react';

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const { user, initialize, initialized, noProfileError, profileErrorDetail, offlineError } = useAuthStore();

  // Someone already signed in has no business on the login screen — send them in.
  // This also covers dev mode, where sign-in happens automatically in the background.
  useEffect(() => {
    if (!initialized) initialize();
  }, [initialized, initialize]);

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      // Use real Firebase Authentication
      await signInWithEmailAndPassword(auth, email, password);
      
      // The onAuthStateChanged listener in authStore will handle the state update
      navigate('/', { replace: true });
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
          <img 
            src="/images/logo-mark-lg.png" 
            alt={`${DEFAULT_COMPANY_NAME} logo`} 
            className="h-24 w-auto object-contain"
          />
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-gray-900">
          CRM Portal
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
            {noProfileError && (
              <div className="bg-amber-50 text-amber-800 p-3 rounded-md text-sm border border-amber-100">
                That sign-in worked, but no CRM account is set up for it. Ask the owner to invite you, or check you used the right email.
                {profileErrorDetail && <p className="mt-2 text-xs text-amber-700 break-words">{profileErrorDetail}</p>}
              </div>
            )}
            {/* A dropped connection is NOT "no account" - say what is actually
                wrong and keep the person signed in (checklist C4). */}
            {offlineError && (
              <div className="bg-sky-50 text-sky-900 p-3 rounded-md text-sm border border-sky-100" data-testid="offline-error">
                <strong>Could not reach the server.</strong> Your login is fine &mdash; check the internet
                connection, then try again.
                <p className="mt-2 text-xs text-sky-700 break-words">{offlineError}</p>
                <button type="button" onClick={() => window.location.reload()} className="mt-2 text-sm font-semibold text-sky-800 underline">
                  Try again
                </button>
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
