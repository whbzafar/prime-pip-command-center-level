import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { VersionedStore, type Kv } from './persist.js';

/**
 * ARTIFACT STORE — files the agent produced, kept on the persistent volume and served only to their owner.
 * Safety: ids are random UUIDs (no user-controlled paths); names are sanitised; only listed file types are accepted and their bytes must match the type;
 * size and per-user quotas apply; HTML and SVG are never rendered inline (always a download); every response is nosniff and sandboxed.
 */
export type Preview = 'text' | 'image' | 'audio' | 'video' | 'pdf' | 'none';
export interface ArtifactMeta { id: string; userId: string; name: string; mime: string; size: number; sha256: string; kind: string; createdAt: number; jobId?: string; description?: string; preview: Preview }
interface TypeDef { mime: string; preview: Preview; magic?: (b: Buffer) => boolean; text?: boolean }
const hex = (b: Buffer, ...sig: number[]) => sig.every((v, i) => b[i] === v);
const TYPES: Record<string, TypeDef> = {
  txt: { mime: 'text/plain', preview: 'text', text: true }, md: { mime: 'text/markdown', preview: 'text', text: true }, json: { mime: 'application/json', preview: 'text', text: true }, csv: { mime: 'text/csv', preview: 'text', text: true },
  lrc: { mime: 'text/plain', preview: 'text', text: true },
  pine: { mime: 'text/plain', preview: 'text', text: true }, mq5: { mime: 'text/plain', preview: 'text', text: true }, py: { mime: 'text/plain', preview: 'text', text: true }, srt: { mime: 'text/plain', preview: 'text', text: true },
  html: { mime: 'text/html', preview: 'none', text: true }, svg: { mime: 'image/svg+xml', preview: 'none', text: true }, // never rendered inline
  png: { mime: 'image/png', preview: 'image', magic: (b) => hex(b, 0x89, 0x50, 0x4e, 0x47) }, jpg: { mime: 'image/jpeg', preview: 'image', magic: (b) => hex(b, 0xff, 0xd8, 0xff) }, webp: { mime: 'image/webp', preview: 'image', magic: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP' },
  wav: { mime: 'audio/wav', preview: 'audio', magic: (b) => b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WAVE' }, mp3: { mime: 'audio/mpeg', preview: 'audio', magic: (b) => b.slice(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  mp4: { mime: 'video/mp4', preview: 'video', magic: (b) => b.slice(4, 8).toString() === 'ftyp' }, webm: { mime: 'video/webm', preview: 'video', magic: (b) => hex(b, 0x1a, 0x45, 0xdf, 0xa3) },
  pdf: { mime: 'application/pdf', preview: 'pdf', magic: (b) => b.slice(0, 5).toString() === '%PDF-' },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', preview: 'none', magic: (b) => hex(b, 0x50, 0x4b) }, pptx: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', preview: 'none', magic: (b) => hex(b, 0x50, 0x4b) }, xlsx: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', preview: 'none', magic: (b) => hex(b, 0x50, 0x4b) },
  stl: { mime: 'model/stl', preview: 'none', magic: (b) => b.slice(0, 5).toString() === 'solid' || b.length > 84 }, obj: { mime: 'text/plain', preview: 'text', text: true }, glb: { mime: 'model/gltf-binary', preview: 'none', magic: (b) => b.slice(0, 4).toString() === 'glTF' },
  zip: { mime: 'application/zip', preview: 'none', magic: (b) => hex(b, 0x50, 0x4b, 0x03, 0x04) },
  gif: { mime: 'image/gif', preview: 'image', magic: (b) => b.slice(0, 4).toString() === 'GIF8' }, epub: { mime: 'application/epub+zip', preview: 'none', magic: (b) => hex(b, 0x50, 0x4b, 0x03, 0x04) },
  ics: { mime: 'text/calendar', preview: 'text', text: true }, vcf: { mime: 'text/vcard', preview: 'text', text: true }, vtt: { mime: 'text/vtt', preview: 'text', text: true }, dxf: { mime: 'image/vnd.dxf', preview: 'text', text: true }, gcode: { mime: 'text/plain', preview: 'text', text: true }, scad: { mime: 'text/plain', preview: 'text', text: true },
  xml: { mime: 'application/xml', preview: 'none', text: true }, kml: { mime: 'application/vnd.google-earth.kml+xml', preview: 'none', text: true }, gpx: { mime: 'application/gpx+xml', preview: 'none', text: true }, geojson: { mime: 'application/geo+json', preview: 'text', text: true },
  js: { mime: 'text/plain', preview: 'text', text: true }, css: { mime: 'text/css', preview: 'text', text: true }, sql: { mime: 'text/plain', preview: 'text', text: true }, yaml: { mime: 'text/plain', preview: 'text', text: true }, tex: { mime: 'text/plain', preview: 'text', text: true },
  mid: { mime: 'audio/midi', preview: 'none', magic: (b) => b.slice(0, 4).toString() === 'MThd' },
};
export const ARTIFACT_TYPES = Object.keys(TYPES);
export const LIMITS = { maxFileBytes: 25 * 1024 * 1024, maxUserBytes: 250 * 1024 * 1024, maxFiles: 500 };
export const safeName = (n: string) => { const base = String(n || '').split(/[\\/]/).pop() || ''; const m = /^(.*?)(?:\.([A-Za-z0-9]{1,5}))?$/.exec(base.trim())!; const stem = (m[1] || 'file').normalize('NFKC').replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/^[. ]+/, '').replace(/\.{2,}/g, '.').trim().slice(0, 70) || 'file'; return m[2] ? `${stem}.${m[2].toLowerCase()}` : stem; };

export class ArtifactStore {
  private store: VersionedStore<ArtifactMeta>;
  constructor(kv: Kv, private dir: string, private now: () => number = Date.now) { this.store = new VersionedStore<ArtifactMeta>(kv, 'artifact'); fs.mkdirSync(dir, { recursive: true }); }
  private userDir(userId: string) { return path.join(this.dir, crypto.createHash('sha1').update(userId).digest('hex').slice(0, 16)); }
  private blob(userId: string, id: string) { if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error('Not found.'); return path.join(this.userDir(userId), id); }
  async list(userId: string, jobId?: string) { return (await this.store.all()).map((x) => x.rec.value).filter((a) => a.userId === userId && (!jobId || a.jobId === jobId)).sort((a, b) => b.createdAt - a.createdAt); }
  async usage(userId: string) { const l = await this.list(userId); return { files: l.length, bytes: l.reduce((s, a) => s + a.size, 0), limits: LIMITS }; }
  async put(userId: string, o: { name: string; data: Buffer; kind: string; jobId?: string; description?: string }): Promise<ArtifactMeta> {
    const name = safeName(o.name); const ext = (/\.([a-z0-9]+)$/.exec(name)?.[1] || ''); const def = TYPES[ext]; if (!def) throw new Error(`File type ".${ext}" is not allowed. Allowed: ${ARTIFACT_TYPES.join(', ')}.`);
    const data = o.data; if (!data.length) throw new Error('The file is empty.'); if (data.length > LIMITS.maxFileBytes) throw new Error('The file is larger than the 25 MB limit.');
    if (def.text && data.includes(0)) throw new Error('A text file cannot contain binary data.'); if (def.magic && !def.magic(data)) throw new Error(`The file content does not look like a real .${ext} file.`);
    const u = await this.usage(userId); if (u.files >= LIMITS.maxFiles) throw new Error('Too many stored files. Delete some first.'); if (u.bytes + data.length > LIMITS.maxUserBytes) throw new Error('Your storage quota (250 MB) is full. Delete some files first.');
    const id = crypto.randomUUID(); fs.mkdirSync(this.userDir(userId), { recursive: true, mode: 0o700 }); const f = this.blob(userId, id), tmp = f + '.tmp';
    fs.writeFileSync(tmp, data, { mode: 0o600 }); fs.renameSync(tmp, f);
    const meta: ArtifactMeta = { id, userId, name, mime: def.mime, size: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex'), kind: String(o.kind || 'file').slice(0, 40), createdAt: this.now(), jobId: o.jobId, description: o.description ? String(o.description).slice(0, 200) : undefined, preview: def.preview };
    await this.store.put(id, meta, { by: 'artifact-store', reason: 'created' }); return meta;
  }
  async meta(userId: string, id: string) { const m = (await this.store.get(id))?.value; if (!m || m.userId !== userId) throw new Error('Not found.'); return m; }
  /** Returns the file path only for the owner, and only if the bytes on disk still match the recorded hash. */
  async open(userId: string, id: string) { const meta = await this.meta(userId, id); const f = this.blob(userId, id); let buf: Buffer; try { buf = fs.readFileSync(f); } catch { throw new Error('The file is missing from storage.'); } if (crypto.createHash('sha256').update(buf).digest('hex') !== meta.sha256) throw new Error('The stored file failed its integrity check.'); return { meta, path: f }; }
  async remove(userId: string, id: string) { await this.meta(userId, id); try { fs.unlinkSync(this.blob(userId, id)); } catch { /* already gone */ } await this.store.remove(id); return true; }
}
