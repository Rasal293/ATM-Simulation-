import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import { NotificationRecord } from '../types/atm';

interface NotificationCenterProps {
  titleLabel: string;
  markAllLabel: string;
  emptyLabel: string;
  refreshNonce?: number;
}

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  titleLabel,
  markAllLabel,
  emptyLabel,
  refreshNonce = 0,
}) => {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/notifications');
      if (res.ok) {
        const data = (await res.json()) as {
          unreadCount: number;
          notifications: NotificationRecord[];
        };
        setNotifications(data.notifications || []);
        setUnreadCount(data.unreadCount || 0);
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [refreshNonce]);

  useEffect(() => {
    if (!open) return;
    loadNotifications();
  }, [open]);

  useEffect(() => {
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const handleMarkRead = async (id: number) => {
    await fetch(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const handleMarkAllRead = async () => {
    await fetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadCount(0);
  };

  const renderCategoryIcon = (n: NotificationRecord) => {
    if (n.category === 'SECURITY') return <ShieldAlert className="w-4 h-4 text-rose-500 shrink-0" />;
    if (n.category === 'LOW_CASH') return <Banknote className="w-4 h-4 text-amber-500 shrink-0" />;
    if (n.category === 'MAINTENANCE') return <Wrench className="w-4 h-4 text-amber-500 shrink-0" />;
    if (n.severity === 'SUCCESS') return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
    if (n.severity === 'WARNING' || n.severity === 'CRITICAL') {
      return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
    }
    return <Info className="w-4 h-4 text-cyan-500 shrink-0" />;
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`${titleLabel} (${unreadCount} unread)`}
        className={`relative flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${
          open
            ? 'border-cyan-500 bg-cyan-500/15 text-cyan-500'
            : 'border-slate-300 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 text-slate-700 dark:text-slate-300 hover:border-cyan-500'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded bg-cyan-500 text-slate-950 font-mono text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-xl nexus-glass bg-white/95 dark:bg-slate-900/95 shadow-2xl z-50 overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">{titleLabel}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {unreadCount} unread alert{unreadCount === 1 ? '' : 's'}
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-medium hover:border-cyan-500 text-slate-700 dark:text-slate-200 transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5 text-cyan-500" />
                <span>{markAllLabel}</span>
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-slate-200/70 dark:divide-slate-800/80">
            {loading && notifications.length === 0 ? (
              <div className="p-4 space-y-2">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/60" />
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">{emptyLabel}</div>
            ) : (
              notifications.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 text-xs transition-colors ${
                    item.isRead
                      ? 'opacity-70 bg-transparent'
                      : 'bg-cyan-50/60 dark:bg-cyan-950/20'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5">{renderCategoryIcon(item)}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold text-slate-900 dark:text-white truncate">{item.title}</p>
                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(item.id)}
                            className="text-[11px] font-medium text-cyan-700 dark:text-cyan-400 hover:underline shrink-0"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5 leading-snug">{item.message}</p>
                      <p className="text-[10px] font-mono text-slate-400 dark:text-slate-500 mt-1">
                        {item.category} · {item.createdAt}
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
};
