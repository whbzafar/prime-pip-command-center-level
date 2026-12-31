import React from 'react';

/**
 * One still star-field behind the whole app. Pure CSS (a single element, no canvas, no JavaScript loop, no animation),
 * so it costs almost nothing: it replaces the ocean, galaxy, aurora and particle effects that kept the GPU busy.
 */
function buildStars(): string {
  let seed = 20260101;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const dots: string[] = [];
  for (let i = 0; i < 140; i++) {
    const x = (rnd() * 100).toFixed(2);
    const y = (rnd() * 100).toFixed(2);
    const big = rnd() > 0.88;
    const size = big ? 1.6 : 1;
    const a = (big ? 0.85 : 0.35 + rnd() * 0.4).toFixed(2);
    const tint = rnd() > 0.7 ? '165,243,252' : '255,255,255';
    dots.push(`radial-gradient(${size}px ${size}px at ${x}% ${y}%, rgba(${tint},${a}), transparent)`);
  }
  return dots.join(',');
}
const STARS = buildStars();

export const StaticStars: React.FC = () => (
  <div aria-hidden data-pp-stars className="pointer-events-none fixed inset-0 z-0" style={{ backgroundImage: STARS, backgroundRepeat: 'no-repeat' }} />
);
