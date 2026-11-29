/**
 * The bell and the account button in the top bar. Moved from the old white header
 * (Header.tsx, retired 26 Nov 2026) with the same behaviour: unread notifications, mark one or
 * all read, and sign out with the real reason shown if it fails.
 */
import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle, AlertCircle, Clock, LogOut } from 'lucide-react';
import { format } from 'date-fns';
import { useAuthStore } from '../store/authStore';
import { useNotificationStore } from '../store/notificationStore';
import { useSignOut } from './useSignOut';

/**
 * notifications.createdAt is written with Firestore's serverTimestamp(), which the client SDK
 * hands back as a Firestore Timestamp object (or briefly null) - never a plain Date or number.
 * date-fns's format() throws "Invalid time value" on those, so normalise to a real Date.
 */
function toDisplayDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  if (typeof value === 'object' && typeof (value as any).toDate === 'function') {
    return (value as any).toDate();
  }
  return null;
}

/** Closes a drop-down on a click outside it or on Escape. */
function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, close]);
  return ref;
}

export function NotificationsButton() {
  const { notifications, subscribeNotifications, markAsRead, markAllAsRead } = useNotificationStore();
  const [open, setOpen] = useState(false);
  const close = useRef(() => setOpen(false)).current;
  const ref = useDismiss(open, close);

  useEffect(() => {
    const unsub = subscribeNotifications();
    return () => unsub();
  }, [subscribeNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-white/85 hover:bg-white/10 hover:text-white"
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute right-1 top-1 min-w-[16px] rounded-full bg-[#f2a33a] px-1 text-center text-[10px] font-bold leading-4 text-[#0f172a]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-line bg-white text-gray-900 shadow-xl">
          <div className="flex items-center justify-between border-b border-line bg-gray-50 p-3">
            <span className="font-semibold text-gray-800">Notifications</span>
            {unreadCount > 0 && (
              <button onClick={markAllAsRead} className="text-xs font-medium text-accent-ink hover:underline">Mark all read</button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500">No notifications</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`cursor-pointer border-b border-gray-100 p-3 transition-colors hover:bg-gray-50 ${!n.isRead ? 'bg-accent-pale/50' : ''}`}
                  onClick={() => !n.isRead && markAsRead(n.id)}
                >
                  <div className="flex items-start space-x-3">
                    <div className="mt-0.5">
                      {n.type === 'Payment Due' && <AlertCircle className="h-4 w-4 text-red-500" />}
                      {n.type === 'Milestone Completed' && <CheckCircle className="h-4 w-4 text-green-500" />}
                      {n.type === 'Work Pending' && <Clock className="h-4 w-4 text-orange-500" />}
                      {n.type === 'System' && <Bell className="h-4 w-4 text-navy-500" />}
                    </div>
                    <div className="flex-1">
                      <p className={`text-sm ${!n.isRead ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>{n.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{n.message}</p>
                      <p className="mt-1 text-xs text-gray-400">
                        {(() => {
                          const d = toDisplayDate(n.createdAt);
                          return d ? format(d, 'MMM d, h:mm a') : 'Just now';
                        })()}
                      </p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** The round initial in the bar; opens who is signed in and Sign out. */
export function AccountButton() {
  const { user } = useAuthStore();
  const [open, setOpen] = useState(false);
  const close = useRef(() => setOpen(false)).current;
  const ref = useDismiss(open, close);
  const { signOut, error } = useSignOut();
  const initial = (user?.name || user?.email || '?').trim().slice(0, 1).toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="inline-flex h-10 items-center gap-2 rounded-full pl-1 pr-1 text-white hover:bg-white/10 lg:pr-3"
        aria-label="Your account"
        aria-expanded={open}
      >
        <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent text-sm font-bold text-white">{initial}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-[160px] truncate text-sm font-medium">{user?.name}</span>
          <span className="block text-xs capitalize text-white/70">{user?.role?.replace('_', ' ')}</span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 max-w-[calc(100vw-16px)] overflow-hidden rounded-xl border border-line bg-white text-gray-900 shadow-xl">
          <div className="border-b border-line p-4">
            <div className="font-medium text-gray-900">{user?.name}</div>
            <div className="text-sm capitalize text-muted">{user?.role?.replace('_', ' ')}</div>
            {user?.email && <div className="mt-0.5 break-all text-xs text-muted">{user.email}</div>}
          </div>
          <button
            type="button"
            onClick={signOut}
            title="Logout"
            className="flex w-full items-center gap-3 px-4 py-3 text-left text-[15px] text-red-700 hover:bg-red-50"
          >
            <LogOut className="h-5 w-5" /> Sign out
          </button>
          {error && (
            <div className="px-4 pb-3 text-sm text-red-700" role="alert">
              Could not sign out - you are still signed in. {error}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
