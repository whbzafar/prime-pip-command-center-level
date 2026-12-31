import React from 'react';

export const BrandMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 100 100" fill="none" className={className} aria-hidden>
    <g fill="var(--pp-brand-bars, #0b7fc0)"><rect x="10" y="55" width="15" height="35" rx="1.5" /><rect x="30" y="40" width="15" height="50" rx="1.5" /><rect x="50" y="25" width="15" height="65" rx="1.5" /><rect x="70" y="10" width="15" height="80" rx="1.5" /></g>
    <path d="M 2 55 Q 40 45 68 15 L 65 2 L 98 2 L 98 35 L 85 32 Q 50 65 5 65 Z" fill="var(--pp-brand-arrow, #5cb8f5)" />
  </svg>
);
