/** Sign out, keeping the real reason on screen if it fails (CLAUDE.md rule 4). */
import { useState } from 'react';
import { useAuthStore } from '../store/authStore';

export function useSignOut() {
  const { logout } = useAuthStore();
  const [error, setError] = useState<string | null>(null);
  const signOut = () => {
    setError(null);
    logout().catch((e) => setError(e?.message || String(e)));
  };
  return { signOut, error };
}
