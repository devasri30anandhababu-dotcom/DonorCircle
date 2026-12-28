import React, { useState, useCallback } from 'react';
import type { AuthUser } from './types.ts';
import { apiRequest, setSessionToken } from './api.ts';
import { ToastHost, type ToastMessage } from './components/ui.tsx';
import { PublicSite } from './pages/PublicSite.tsx';
import { AuthPages } from './pages/AuthPages.tsx';
import { DonorDashboard } from './pages/DonorDashboard.tsx';
import { OrganizerDashboard } from './pages/OrganizerDashboard.tsx';
import { AdminDashboard } from './pages/AdminDashboard.tsx';

type View =
  | 'public'
  | 'login'
  | 'register-donor'
  | 'register-organizer'
  | 'dashboard';

let toastSeq = 1;

export default function App() {
  const [view, setView] = useState<View>('public');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((kind: 'success' | 'error' | 'info', text: string) => {
    const id = toastSeq++;
    setToasts((prev) => [...prev, { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleAuthenticated = useCallback(
    (token: string, authedUser: AuthUser) => {
      setSessionToken(token);
      setUser(authedUser);
      setView('dashboard');
      notify('success', `Welcome, ${authedUser.organizationName || authedUser.fullName}.`);
    },
    [notify]
  );

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear local session regardless
    }
    setSessionToken(null);
    setUser(null);
    setView('public');
    notify('info', 'You have signed out safely.');
  }, [notify]);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  let content: React.ReactNode;

  if (view === 'dashboard' && user) {
    if (user.role === 'DONOR') {
      content = (
        <DonorDashboard
          user={user}
          onLogout={handleLogout}
          onHome={() => setView('public')}
          onNotify={notify}
          onUserUpdate={setUser}
        />
      );
    } else if (user.role === 'ORGANIZER') {
      content = (
        <OrganizerDashboard
          user={user}
          onLogout={handleLogout}
          onHome={() => setView('public')}
          onNotify={notify}
        />
      );
    } else {
      content = (
        <AdminDashboard
          user={user}
          onLogout={handleLogout}
          onHome={() => setView('public')}
          onNotify={notify}
        />
      );
    }
  } else if (view === 'login' || view === 'register-donor' || view === 'register-organizer') {
    content = (
      <AuthPages
        mode={view}
        onChangeMode={setView}
        onBackHome={() => setView('public')}
        onAuthenticated={handleAuthenticated}
      />
    );
  } else {
    content = (
      <PublicSite
        user={user}
        onGoAuth={(m) => setView(m)}
        onGoDashboard={() => setView('dashboard')}
        onNotify={notify}
      />
    );
  }

  return (
    <>
      {content}
      <ToastHost toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
