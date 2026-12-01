/* Platform presets: aspect ratio, recommended length, caption-safe area. These are sensible defaults, not guarantees:
   platforms change their rules and UI overlays, so the numbers live here in one place for the team to confirm and adjust. */
export type PlatformId = 'youtube' | 'shorts' | 'tiktok' | 'reels' | 'facebook' | 'linkedin';
export interface PlatformPreset {
  id: PlatformId; name: string; aspect: [number, number]; altAspects: [number, number][]; width: number; height: number;
  recommendedSec: [number, number];
  /** Share of the frame (0–1) kept free of text on each side, for app buttons and captions the platform draws itself. */
  safe: { top: number; bottom: number; left: number; right: number };
  /** Vertical centre of captions as a share of frame height. */
  captionY: number; maxCaptionWords: number; note: string;
}
export const PLATFORMS: Record<PlatformId, PlatformPreset> = {
  youtube: { id: 'youtube', name: 'YouTube', aspect: [16, 9], altAspects: [], width: 1920, height: 1080, recommendedSec: [60, 600], safe: { top: 0.05, bottom: 0.08, left: 0.05, right: 0.05 }, captionY: 0.86, maxCaptionWords: 9, note: 'Long-form: more depth, slower pace' },
  shorts: { id: 'shorts', name: 'YouTube Shorts', aspect: [9, 16], altAspects: [], width: 1080, height: 1920, recommendedSec: [15, 60], safe: { top: 0.1, bottom: 0.22, left: 0.06, right: 0.14 }, captionY: 0.64, maxCaptionWords: 6, note: 'Fast pace, hook in the first 3 seconds' },
  tiktok: { id: 'tiktok', name: 'TikTok', aspect: [9, 16], altAspects: [], width: 1080, height: 1920, recommendedSec: [15, 60], safe: { top: 0.12, bottom: 0.24, left: 0.06, right: 0.16 }, captionY: 0.62, maxCaptionWords: 6, note: 'Strong hook, high retention' },
  reels: { id: 'reels', name: 'Instagram Reels', aspect: [9, 16], altAspects: [], width: 1080, height: 1920, recommendedSec: [15, 60], safe: { top: 0.12, bottom: 0.22, left: 0.06, right: 0.14 }, captionY: 0.64, maxCaptionWords: 6, note: 'Visual storytelling, clean frames' },
  facebook: { id: 'facebook', name: 'Facebook', aspect: [9, 16], altAspects: [[16, 9], [4, 5]], width: 1080, height: 1920, recommendedSec: [20, 90], safe: { top: 0.1, bottom: 0.2, left: 0.06, right: 0.12 }, captionY: 0.66, maxCaptionWords: 7, note: 'Engagement-focused; works with 9:16 or 16:9' },
  linkedin: { id: 'linkedin', name: 'LinkedIn', aspect: [1, 1], altAspects: [[16, 9]], width: 1080, height: 1080, recommendedSec: [20, 90], safe: { top: 0.06, bottom: 0.1, left: 0.06, right: 0.06 }, captionY: 0.8, maxCaptionWords: 8, note: 'Professional presentation, captions always on' },
};
export const isPlatform = (x: unknown): x is PlatformId => typeof x === 'string' && x in PLATFORMS;

/** True when width:height matches the preset's aspect (or one of its alternates) within 2%. */
export function aspectMatches(w: number, h: number, p: PlatformPreset): boolean {
  if (!w || !h) return false;
  return [p.aspect, ...p.altAspects].some(([a, b]) => Math.abs(w / h - a / b) / (a / b) <= 0.02);
}
