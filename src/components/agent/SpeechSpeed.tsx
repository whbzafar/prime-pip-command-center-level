import React, { useState } from 'react';
import { getStoredUser } from '../../utils/authClient';
const key = () => 'prime:speed:' + (getStoredUser()?.id || 'guest');
const speeds = [0.65, 0.8, 1, 1.15, 1.25, 1.5, 1.75, 2];
export function speechRate() {
  try {
    const n = Number(localStorage.getItem(key()));
    return speeds.includes(n) ? n : 1;
  } catch {
    return 1;
  }
}
export function SpeechSpeed() {
  const [rate, set] = useState(speechRate);
  return (
    <select
      className="rounded-lg border border-white/15 bg-slate-900 px-1 py-1 text-xs text-cyan-100"
      title="Speech speed for the next reply"
      aria-label="Speech speed"
      value={rate}
      onChange={(e) => {
        set(Number(e.target.value));
        try {
          localStorage.setItem(key(), e.target.value);
        } catch {}
      }}
    >
      {speeds.map((n) => (
        <option key={n} value={n}>
          {n}×
        </option>
      ))}
    </select>
  );
}
