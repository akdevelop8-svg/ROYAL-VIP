import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { notificationService } from '../../services/demoServices';
import type { AppNotification, NotificationCategory } from '../../types';
import { formatDateTime } from '../../utils/format';

const CATEGORY_LABELS: Record<NotificationCategory, string> = {
  recharge: 'Recharge',
  withdrawal: 'Withdrawal',
  purchase: 'Plan',
  reward: 'Reward',
  announcement: 'Notice',
  support: 'Support',
};

export function NotificationsPage() {
  const { user, refreshUserState } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);

  const loadNotifications = async () => {
    if (!user) return;
    const list = await notificationService.listForUser(user.id);
    setItems(list);
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const handleMarkRead = async (id: string) => {
    await notificationService.markAsRead(id);
    await Promise.all([loadNotifications(), refreshUserState()]);
  };

  const handleMarkAllRead = async () => {
    if (!user) return;
    await notificationService.markAllAsRead(user.id);
    await Promise.all([loadNotifications(), refreshUserState()]);
  };

  const unreadCount = items.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6 animate-royal-in">
      <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-royal-50 text-royal-800 flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-2xl font-extrabold text-slate-950 tracking-tight">Notifications</h1>
              <p className="text-xs text-slate-500 tabular-nums">{unreadCount} unread</p>
            </div>
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="min-h-[38px] px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <CheckCheck className="w-4 h-4 text-royal-700" />
              <span>Mark All Read</span>
            </button>
          )}
        </div>

        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
            No notifications yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((n) => (
              <div
                key={n.id}
                className={`py-4 px-3 -mx-3 rounded-xl transition-colors ${
                  n.isRead ? 'bg-white' : 'bg-royal-50/45'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap tabular-nums">
                      <span className="font-bold text-royal-800">
                        {CATEGORY_LABELS[n.category]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateTime(n.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className={n.isRead ? 'text-slate-400' : 'font-bold text-amber-700'}>
                        {n.isRead ? 'Read' : 'Unread'}
                      </span>
                    </div>
                    <h2 className="text-sm font-bold text-slate-950">{n.title}</h2>
                    <p className="text-xs text-slate-700 leading-relaxed">{n.body}</p>
                    {n.imageUrl && (
                      <div className="pt-2">
                        <img
                          src={n.imageUrl}
                          alt={n.title}
                          referrerPolicy="no-referrer"
                          className="max-h-48 w-auto rounded-xl border border-slate-200 object-cover"
                        />
                      </div>
                    )}
                  </div>

                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="min-h-[34px] px-3 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 shrink-0 cursor-pointer"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
