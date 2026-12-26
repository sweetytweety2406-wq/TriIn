import React, { useState, useEffect } from 'react';
import { Timer, Radio, Music, Play, Pause, RotateCcw } from 'lucide-react';

export default function ModeWidget({ mode }) {
  // Simple Pomodoro state for StudyIn
  const [seconds, setSeconds] = useState(25 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSeconds((s) => (s > 0 ? s - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [running]);

  const mins = String(Math.floor(seconds / 60)).padStart(2, '0');
  const secs = String(seconds % 60).padStart(2, '0');

  if (mode === 'studyin') {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 16px', borderRadius: 'var(--radius)',
        background: '#fef3c7', border: '1px solid #f59e0b', color: '#78350f', marginBottom: 14,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Timer size={18} color="#d97706" />
          <span style={{ fontWeight: 700, fontSize: 13 }}>Study Pomodoro</span>
          <strong style={{ fontSize: 18, fontVariantNumeric: 'tabular-nums' }}>{mins}:{secs}</strong>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button onClick={() => setRunning(!running)} style={widgetBtn('#059669')}>
            {running ? <Pause size={13} /> : <Play size={13} />} {running ? 'Pause' : 'Start Focus'}
          </button>
          <button onClick={() => { setRunning(false); setSeconds(25 * 60); }} style={widgetBtn('#b45309')}>
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'workin') {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '10px 14px', borderRadius: 'var(--radius)',
        background: 'rgba(37, 99, 235, 0.1)', border: '1px solid var(--border)',
        fontSize: 12, marginBottom: 14,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radio size={15} color="#22c55e" />
          <strong>Socket.IO Telemetry:</strong>
          <span style={{ color: '#22c55e', fontWeight: 600 }}>● Connected</span>
        </div>
        <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>
          Latency: 12ms · Room Isolated
        </span>
      </div>
    );
  }

  
 return null;
}



const widgetBtn = (bg) => ({
  background: bg, color: '#fff', border: 'none', borderRadius: 8,
  padding: '6px 12px', fontSize: 12, fontWeight: 600,
  display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer',
});
