export const demo = 'https://web.metatrader.app/terminal?lang=en';
export const downloads = 'https://www.metatrader5.com/en/download';
export const apps = {
  Android: 'https://play.google.com/store/apps/details?id=net.metaquotes.metatrader5',
  'iPhone / iPad': 'https://apps.apple.com/app/id413251709',
  Windows: downloads, macOS: downloads, Linux: downloads, Desktop: downloads,
};
export type Device = keyof typeof apps;
export function device(ua: string, touch: number): Device {
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && touch > 1)) return 'iPhone / iPad';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Desktop';
}

// External navigation only. Never fetch broker HTML, proxy a login or store access links.
export function brokerLink(raw: string) {
  const value = raw.trim();
  if (!/^https:\/\//i.test(value) || /[\s\\@?#]/.test(value) || !/^[\x21-\x7e]+$/.test(value)) return null;
  try {
    const u = new URL(value);
    if (u.port || u.username || u.password || !/^https:\/\/[a-z0-9.-]+(?:\/|$)/i.test(value)) return null;
    if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname)) return null;
    if (/(^|\.)(xn--|localhost$|local$|internal$|metatrader\.app$|metatraderweb\.app$)/.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}
