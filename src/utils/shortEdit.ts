import {paintReplay} from './reelReplay'
import { FONT, rr } from './postVisuals';
import { chunkCaption } from './timeline';
import type { Box } from './sectionDirector';

export interface ShortScene { roman?:string; match?:RegExp; step?:number; say: string; caption: string; target: string }
export interface ShortScript { hookRoman?:string; ctaRoman?:string; style?:number; hook: string; headline: string; scenes: ShortScene[]; cta: string }

export function readSpokenRange(buffer: AudioBuffer) {
  // Scan both ends in 10 ms windows. Keep room around consonants.
  const size = Math.max(1, Math.round(buffer.sampleRate / 100));
  const samples = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
  const audible = (from: number) => samples.some(track => {
    const end = Math.min(track.length, from + size);
    let energy = 0;
    for (let i = from; i < end; i++) energy += track[i] * track[i];
    return energy / (end - from) > 0.000025;
  });
  let first = 0;
  let last = Math.floor((buffer.length - 1) / size) * size;
  while (first < last && !audible(first)) first += size;
  while (last > first && !audible(last)) last -= size;
  if (last - first < size * 25) return { offset: 0, duration: buffer.duration };
  const start = Math.max(0, first - size * 8);
  const end = Math.min(buffer.length, last + size * 13);
  return { offset: start / buffer.sampleRate, duration: (end - start) / buffer.sampleRate };
}

export function shortCaptions(say: string, duration: number) {
  const groups = chunkCaption(say, 4);
  const total = groups.reduce((sum, line) => sum + line.length, 0);
  let elapsed = 0;
  return groups.map(text => {
    const start = elapsed;
    elapsed += duration * text.length / Math.max(1, total);
    return { start, end: elapsed, text };
  });
}

interface Frame {
  elapsed?: number; guide?:string; step?:number; portion?:number; style?:number;
  width: number; height: number; title: string; headline: string; caption: string; index: number;
  parts: number; phase: 'intro' | 'overview' | 'part' | 'outro'; progress: number; accent: string;
  clip: CanvasImageSource; crop: Box; screen: Box; target?: Box | null;
}

function titleAt(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, size: number, color: string, max = 3) {
  const lines: string[] = [];
  let fontSize = size;
  for (; fontSize >= size * .52; fontSize -= size * .07) {
    ctx.font = '800 ' + fontSize + 'px ' + FONT;
    lines.length = 0;
    for (const word of text.split(/\s+/)) {
      const i = lines.length - 1;
      if (i < 0 || ctx.measureText(lines[i] + ' ' + word).width > width) lines.push(word);
      else lines[i] += ' ' + word;
    }
    if (lines.length <= max) break;
  }
  ctx.fillStyle = color;
  const shown = lines.slice(0, max);
  shown.forEach((line, i) => ctx.fillText(i === max - 1 && lines.length > max ? line + '…' : line, x, y + i * fontSize * 1.04, width));
}

const easeIn=(t=1)=>1-(1-Math.min(1,t/.32))**3
export function paintShortFrame(ctx: CanvasRenderingContext2D, f: Frame) {
  const { width: w, height: h, screen, crop } = f;
  const wide = w > h;
  const u = Math.min(w, h) / 1080;
  const margin = 68 * u;
  const textX = wide ? w * .69 : margin;
  const textWidth = wide ? w - textX - margin : w * .76;
  ctx.save();
  ctx.textBaseline = 'top';
  const gradient = ctx.createLinearGradient(0, 0, w, h);
  gradient.addColorStop(0, '#071017'); gradient.addColorStop(.65, '#121f29'); gradient.addColorStop(1, '#071017');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = f.accent; ctx.fillRect(margin, 89 * u, 24 * u, 4 * u);
  ctx.font = '800 ' + 23 * u + 'px ' + FONT;
  ctx.fillText('PRIMEPIPFX', margin + 38 * u, 77 * u);
  ctx.fillStyle = '#9eafbb'; ctx.fillText(f.title, margin + 225 * u, 77 * u, w * .53);

  if(!wide){
    const count=f.parts+2
    const step=(textWidth+10*u)/count
    for(let n=0;n<count;n++){
      ctx.fillStyle=n<=f.index?f.accent:'#2c4352'
      const width=(step-10*u)*(n===f.index ? .15+.85*easeIn(f.elapsed):1)
      ctx.fillRect(margin+n*step,125*u,width,5*u)
    }
  }
  const actionText = f.phase === 'part' ? 'STEP ' + f.index + ' OF ' + f.parts : f.phase === 'outro' ? 'TRY IT IN THE TERMINAL' : 'TERMINAL WALKTHROUGH';
  const ease= easeIn((f.elapsed||0)*(f.style===2?1.6:1));
  ctx.save();ctx.translate(f.style===1?(ease-1)*48*u:0,(1-ease)*24*u);ctx.globalAlpha=.3+.7*ease;
  const headlineY = wide ? h * .27 : Math.max(190 * u, h * .13);
  ctx.font = '700 ' + 21 * u + 'px ' + FONT; ctx.fillStyle = f.accent;
  ctx.fillText(actionText, textX, headlineY - 38 * u, textWidth);
  titleAt(ctx, f.headline, textX, headlineY, textWidth, (f.phase === 'intro' ? 83 : 72) * u, '#f6fafc', wide ? 5 : 2);

  ctx.restore();
  ctx.save();
  rr(ctx, screen.x, screen.y, screen.w, screen.h, 21 * u);
  ctx.clip();
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#09151e';
  ctx.fillRect(screen.x, screen.y, screen.w, screen.h);
  const scale = Math.min(screen.w / crop.w, screen.h / crop.h);
  const sw = crop.w * scale;
  const sh = crop.h * scale;
  const sx = screen.x + (screen.w - sw) / 2;
  const sy = screen.y + (screen.h - sh) / 2;
  if(f.step!==undefined)paintReplay(ctx,screen,f.step,f.portion??0);
  else if(f.guide){
    // Explain an unmatched feature as a card instead of replaying an unrelated screen.
    const left=screen.x+48*u,top=screen.y+screen.h*.18
    ctx.fillStyle=f.accent
    ctx.fillRect(left,top,Math.max(.1,f.portion||0)*(screen.w-96*u),6*u)
    ctx.font='800 '+26*u+'px '+FONT
    ctx.fillText('QUICK GUIDE   /   '+String(f.index).padStart(2,'0'),left,top+44*u)
    titleAt(ctx,f.guide,left,top+(145-ease*24)*u,screen.w-96*u,58*u,'#f6fafc',6)
  }
  else ctx.drawImage(f.clip, crop.x, crop.y, crop.w, crop.h, sx, sy, sw, sh);
  if (f.step===undefined && f.target && f.phase === 'part') {
    const t = f.target;
    ctx.strokeStyle = f.accent;
    ctx.lineWidth = (4+3*(1-ease))*u;ctx.shadowColor=f.accent;ctx.shadowBlur=12*u;
    rr(ctx, sx + (t.x - crop.x) * scale, sy + (t.y - crop.y) * scale,
      t.w * scale, t.h * scale, 12 * u);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#718497'; ctx.lineWidth = 2 * u;
  rr(ctx, screen.x, screen.y, screen.w, screen.h, 21 * u); ctx.stroke();

  if (f.caption) {
    const y = wide ? h * .69 : h * .715;
    const captionWidth = wide ? textWidth : w * .81;
    ctx.fillStyle = '#070e16';
    rr(ctx, textX - 9 * u, y - 8 * u, captionWidth + 18 * u, (wide ? 102 : 116) * u, 12 * u); ctx.fill();
    if (/[\u0600-\u06ff]/.test(f.caption)) {
      ctx.save(); ctx.direction = 'rtl'; ctx.textAlign = 'right';
      ctx.font = '700 ' + 50 * u + 'px "Noto Nastaliq Urdu", "Segoe UI", sans-serif';
      ctx.fillStyle = '#f6fafc';
      ctx.fillText(f.caption, textX + captionWidth - 10 * u, y + 15 * u, captionWidth - 16 * u);
      ctx.restore();
    } else {
      ctx.fillStyle=f.accent;ctx.fillRect(textX-9*u,y-4*u,6*u,104*u);
      titleAt(ctx, f.caption, textX + 10 * u, y + 5 * u, captionWidth - 20 * u, 46 * u, '#f6fafc', 2);
    }
  }
  const footer = wide ? h * .91 : h * .82;
  ctx.fillStyle = '#aebec8'; ctx.font = '600 ' + 22 * u + 'px ' + FONT;
  if (/[\u0600-\u06ff]/.test(f.caption)) {
    ctx.save();ctx.direction='rtl';ctx.textAlign='right';ctx.font='600 '+28*u+'px "Segoe UI",sans-serif';
    ctx.fillText('صرف تعلیمی مقصد کے لیے۔ ٹریڈنگ میں نقصان کا خطرہ ہے۔',w-margin,footer,w-margin*2);ctx.restore();
  } else ctx.fillText('Educational only. Trading carries risk.', margin, footer, w - margin * 2);
  ctx.fillStyle = '#2d4654'; ctx.fillRect(margin, footer + 33 * u, w - 2 * margin, 4 * u);
  ctx.fillStyle = f.accent; ctx.fillRect(margin, footer + 33 * u, (w - 2 * margin) * f.progress, 4 * u);
  ctx.restore();
}
