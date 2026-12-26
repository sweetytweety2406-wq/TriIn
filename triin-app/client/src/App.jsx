import React, { useState, useEffect } from 'react';
import AuthPage from './pages/AuthPage';
import WorkspaceDashboard from './pages/WorkspaceDashboard';
import { api } from './api/client';

export default function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('triin_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('triin_token') || null);
  const [mode, setMode] = useState(() => user?.mode || 'workin');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', mode);
  }, [mode]);

  const handleAuthSuccess = (chosenMode, userData, jwtToken) => {
    setMode(chosenMode);
    setUser(userData);
    setToken(jwtToken);
  };

  const handleChangeMode = async (newMode) => {
    setMode(newMode);
    try {
      await api.patch('/auth/mode', { mode: newMode });
      const updated = { ...user, mode: newMode };
      setUser(updated);
      localStorage.setItem('triin_user', JSON.stringify(updated));
    } catch (err) {
      console.error('Failed to persist mode:', err);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('triin_token');
    localStorage.removeItem('triin_user');
    setUser(null);
    setToken(null);
  };

  return user && token ? (
    <WorkspaceDashboard
      user={user}
      token={token}
      mode={mode}
      onChangeMode={handleChangeMode}
      onLogout={handleLogout}
    />
  ) : (
    <AuthPage onAuthSuccess={handleAuthSuccess} />
  );
}
