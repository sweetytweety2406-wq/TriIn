import React, { useState } from 'react';
import { MODES } from '../config/modes';
import { api } from '../api/client';

export default function AuthPage({ onAuthSuccess }) {
  const [selectedMode, setSelectedMode] = useState('workin');
  const [isSignup, setIsSignup] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const active = MODES[selectedMode];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isSignup ? '/auth/signup' : '/auth/login';
      const payload = isSignup
        ? { name: form.name, email: form.email, password: form.password, mode: selectedMode }
        : { email: form.email, password: form.password, mode: selectedMode };

      const { data } = await api.post(endpoint, payload);

      // Save token & user for persistence
      localStorage.setItem('triin_token', data.token);
      localStorage.setItem('triin_user', JSON.stringify(data.user));

      onAuthSuccess(data.user.mode, data.user, data.token);
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong. Is the server running?');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr', height: '100vh', background: '#fff', color: '#0f172a' }}>
      {/* Left Brand Panel */}
      <div style={{
        background: 'linear-gradient(145deg, #13112b 0%, #1e1b4b 55%, #312e81 100%)',
        color: '#fff',
        padding: '48px 56px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
      }}>
        <div>
          <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.02em' }}>TriIn</div>
          <div style={{ fontSize: 11, letterSpacing: '0.12em', color: '#a5b4fc', marginTop: 2 }}>
            ONE PLATFORM. THREE SPACES.
          </div>
        </div>

        <div>
          <h1 style={{ fontSize: 38, lineHeight: 1.15, fontWeight: 800, marginBottom: 12 }}>
            One platform. Three tailored workspace experiences.
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: 15, marginBottom: 28 }}>
            Tailored environments for learning, working, and lounging.
          </p>

          <div style={{ display: 'grid', gap: 12 }}>
            {Object.values(MODES).map((mode) => {
              const Icon = mode.icon;
              const isActive = selectedMode === mode.id;
              return (
                <div
                  key={mode.id}
                  onClick={() => setSelectedMode(mode.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '14px 16px',
                    borderRadius: 12,
                    cursor: 'pointer',
                    background: isActive ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)',
                    border: isActive ? `1px solid ${mode.accent}` : '1px solid rgba(255,255,255,0.1)',
                    transition: 'all 0.2s ease',
                  }}
                >
                  <div style={{
                    width: 40, height: 40, borderRadius: 10,
                    background: mode.accent, display: 'grid', placeItems: 'center', flexShrink: 0,
                  }}>
                    <Icon size={20} color="#fff" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{mode.brand}</div>
                    <div style={{ fontSize: 12, color: '#cbd5e1' }}>{mode.tagline}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p style={{ fontSize: 12, color: '#94a3b8' }}>
          Select your entry mode. Your workspace, theme, and features sync instantly.
        </p>
      </div>

      {/* Right Auth Form */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 40 }}>
        <div style={{ width: '100%', maxWidth: 420 }}>
          <h2 style={{ fontSize: 28, fontWeight: 800, textAlign: 'center', marginBottom: 6 }}>
            {isSignup ? 'Create your TriIn account' : 'Sign in to TriIn'}
          </h2>
          <p style={{ textAlign: 'center', color: '#64748b', fontSize: 14, marginBottom: 24 }}>
            Choose your entry mode to configure your space
          </p>

          {/* 3-Mode Selector Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10, marginBottom: 24 }}>
            {Object.values(MODES).map((mode) => {
              const Icon = mode.icon;
              const isSelected = selectedMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSelectedMode(mode.id)}
                  style={{
                    padding: '14px 8px',
                    borderRadius: 12,
                    border: isSelected ? `2px solid ${mode.accent}` : '1px solid #e2e8f0',
                    background: isSelected ? `${mode.accent}12` : '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 6,
                    transition: 'all 0.2s ease',
                  }}
                >
                  <Icon size={20} color={mode.accent} />
                  <span style={{ fontWeight: 700, fontSize: 13, color: '#0f172a' }}>{mode.brand}</span>
                  <span style={{ fontSize: 11, color: '#64748b' }}>{mode.label}</span>
                </button>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
            {isSignup && (
              <div>
                <label style={labelStyle}>Full Name</label>
                <input
                  required
                  type="text"
                  placeholder="Sweety M"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  style={inputStyle}
                />
              </div>
            )}

            <div>
              <label style={labelStyle}>Email Address</label>
              <input
                required
                type="email"
                placeholder="you@triin.app"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={labelStyle}>Password</label>
              <input
                required
                type="password"
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                style={inputStyle}
              />
            </div>

            {/* Error Banner */}
            {error && (
              <div style={{ color: '#dc2626', fontSize: 13, background: '#fef2f2', padding: '8px 12px', borderRadius: 8 }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                padding: '12px',
                borderRadius: 10,
                border: 'none',
                background: active.accent,
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
                marginTop: 4,
              }}
            >
              {loading
                ? 'Please wait...'
                : isSignup
                  ? `Sign up for ${active.brand}`
                  : `Continue to ${active.brand} →`}
            </button>
          </form>

          <p style={{ textAlign: 'center', fontSize: 13, color: '#64748b', marginTop: 20 }}>
            {isSignup ? 'Already have an account? ' : 'New user? '}
            <button
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setError('');
              }}
              style={{ background: 'none', border: 'none', color: active.accent, fontWeight: 700, cursor: 'pointer' }}
            >
              {isSignup ? 'Sign in' : 'Sign up here'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

const labelStyle = { display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#334155' };
const inputStyle = {
  width: '100%',
  padding: '11px 14px',
  borderRadius: 8,
  border: '1px solid #cbd5e1',
  fontSize: 14,
  outline: 'none',
  background: '#f8fafc',
};
