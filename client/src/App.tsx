import { useState } from 'react';
import { getToken, setToken } from './api';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import type { User } from './types';

export default function App() {
  const [user, setUser] = useState<User | null>(() => {
    if (getToken()) return { id: '', email: '', cashBalance: 0 };
    return null;
  });

  function handleLogout() {
    setToken(null);
    setUser(null);
  }

  if (!getToken()) {
    return <AuthPage onAuth={(u) => setUser(u)} />;
  }

  return <DashboardPage user={user ?? { id: '', email: '…', cashBalance: 0 }} onLogout={handleLogout} />;
}
