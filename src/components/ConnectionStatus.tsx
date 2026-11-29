import { useEffect, useState } from 'react';
import { CloudOff, RefreshCw } from 'lucide-react';

/**
 * Tells the user, plainly, whether the app is online — and reassures them that
 * anything they save offline is kept and will sync. This is the trust piece of
 * offline support: without it, a save in a dead-signal area looks like it failed
 * and the office manager stops trusting the system.
 */
function useOnlineStatus() {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);
  return online;
}

/** Compact pill for the header. Silent when online; a clear amber notice when not. */
export function ConnectionStatus() {
  const online = useOnlineStatus();
  // Show a brief "back online, syncing" flash when the connection returns.
  const [justReconnected, setJustReconnected] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);

  useEffect(() => {
    if (!online) {
      setWasOffline(true);
      return;
    }
    if (wasOffline) {
      setJustReconnected(true);
      setWasOffline(false);
      const t = setTimeout(() => setJustReconnected(false), 4000);
      return () => clearTimeout(t);
    }
  }, [online, wasOffline]);

  if (!online) {
    return (
      <div
        className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-medium border border-amber-200"
        title="You are offline. Everything you save is kept on this device and will upload automatically when you are back online."
      >
        <CloudOff className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Offline — saved here, will sync</span>
        <span className="sm:hidden">Offline</span>
      </div>
    );
  }

  if (justReconnected) {
    return (
      <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-green-100 text-green-800 text-xs font-medium border border-green-200">
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        <span className="hidden sm:inline">Back online — syncing</span>
        <span className="sm:hidden">Syncing</span>
      </div>
    );
  }

  return null;
}
