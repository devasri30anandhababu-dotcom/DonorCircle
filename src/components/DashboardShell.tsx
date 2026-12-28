import React, { useState, useEffect, useCallback } from 'react';
import { Bell, LogOut, Menu, X, CheckCheck } from 'lucide-react';
import type { AuthUser, NotificationItem } from '../types.ts';
import { apiRequest } from '../api.ts';
import { BrandMark } from './ui.tsx';

export interface NavItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function DashboardShell({
  user,
  roleLabel,
  navItems,
  activeTab,
  onSelectTab,
  onLogout,
  onHome,
  headerAction,
  children,
}: {
  user: AuthUser;
  roleLabel: string;
  navItems: NavItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  onLogout: () => void;
  onHome: () => void;
  headerAction?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ unreadCount: number; items: NotificationItem[] }>('/api/notifications');
      setUnreadCount(res.unreadCount);
      setNotifications(res.items);
    } catch {
      // Quietly ignore background poll errors
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications, activeTab]);

  const markRead = async (id: number) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      await loadNotifications();
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      await loadNotifications();
    } catch {
      // ignore
    }
  };

  const activeNav = navItems.find((n) => n.id === activeTab);

  return (
    <div className="min-h-screen bg-[#FFF0F3] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#24030A]/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-gradient-to-b from-[#3B0712] via-[#4A0815] to-[#2B040D] text-white flex flex-col transform transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-pink-200/15">
          <button
            type="button"
            onClick={onHome}
            className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0"
          >
            <BrandMark className="w-7 h-7" />
            <span className="font-display font-bold text-lg tracking-tight text-white">
              DonorCircle
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden text-pink-200 hover:text-white p-1"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-4 border-b border-pink-200/15">
          <div className="text-xs text-pink-200/90">{roleLabel}</div>
          <div className="mt-1 text-sm font-semibold text-white truncate">
            {user.organizationName || user.fullName}
          </div>
          <div className="text-xs text-pink-200/75 truncate">{user.email}</div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Dashboard navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-r from-[#8C0F1F] to-[#D6336C] text-white shadow-sm'
                    : 'text-pink-100/90 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge && item.badge > 0 ? (
                  <span className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded bg-pink-400/25 text-white shrink-0">
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-pink-200/15">
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium text-pink-100/90 hover:bg-white/10 hover:text-white transition-colors"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-[#F4C8D6] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#5C0C1B] hover:text-[#3B0712] rounded-md"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-[#8C4D5C] hidden sm:inline whitespace-nowrap">{roleLabel}</span>
              <span className="text-[#F4C8D6] hidden sm:inline">/</span>
              <span className="font-semibold text-[#4A0815] truncate">
                {activeNav?.label || 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerAction}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  if (!notifOpen) void loadNotifications();
                }}
                className="relative p-2 rounded-md border border-[#F4C8D6] text-[#5C0C1B] hover:bg-[#FFF0F3] transition-colors"
                aria-label={`Notifications (${unreadCount} unread)`}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded bg-[#D6336C] text-white text-[10px] font-mono font-semibold tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-[#F4C8D6] rounded-lg shadow-lg z-40">
                  <div className="px-4 py-3 border-b border-[#F4C8D6] flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#4A0815]">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#8C0F1F] hover:text-[#D6336C] hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-rose-100">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-sm text-slate-500">
                        You are all caught up.
                      </div>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => void markRead(n.id)}
                          className={`w-full text-left px-4 py-3 hover:bg-[#FFF0F3]/60 transition-colors ${
                            n.isRead ? 'bg-white' : 'bg-[#FFE4EC]/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900">{n.title}</span>
                            {!n.isRead && (
                              <span className="text-[10px] font-medium text-[#D6336C] shrink-0">Unread</span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                          <div className="mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                            {n.createdAt.slice(0, 16).replace('T', ' ')}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
