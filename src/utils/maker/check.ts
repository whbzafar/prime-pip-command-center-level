/** Looks into every finished file: is it really what its name says, and can it be used? Measured in the browser, nothing is assumed. */
import { hear } from './wav';

export interface MadeFile { name: string; data: Uint8Array; type: string }
export interface FileCheck { name: string; ok: boolean; detail: string }
export const extOf = (n: string) => (/\.([a-z0-9]+)$/i.exec(n) || [])[1]?.toLowerCase() || '';
export const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', wav: 'audio/wav', mid: 'audio/midi',
  zip: 'application/zip', epub: 'application/epub+zip', stl: 'model/stl', glb: 'model/gltf-binary', obj: 'text/plain', json: 'application/json', csv: 'text/csv', html: 'text/html', md: 'text/markdown', txt: 'text/plain', ics: 'text/calendar', vcf: 'text/vcard',
  srt: 'text/plain', vtt: 'text/vtt', lrc: 'text/plain', dxf: 'image/vnd.dxf', xml: 'application/xml', kml: 'application/vnd.google-earth.kml+xml', gpx: 'application/gpx+xml', geojson: 'application/geo+json', gcode: 'text/plain', scad: 'text/plain', js: 'text/plain', css: 'text/css', sql: 'text/plain', py: 'text/plain', yaml: 'text/plain', tex: 'text/plain',
};
export const isText = (ext: string) => /^(?:txt|md|csv|json|html|svg|ics|vcf|srt|vtt|lrc|obj|dxf|xml|kml|gpx|geojson|gcode|scad|js|css|sql|py|yaml|tex)$/.test(ext);
const starts = (b: Uint8Array, s: string, at = 0) => [...s].every((c, i) => b[at + i] === c.charCodeAt(0));
const size = (n: number) => (n < 1024 ? `${n} bytes` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/** What can be said from the bytes alone. A file that ends too early counts as damaged. */
export function checkBytes(f: MadeFile): FileCheck { try { return readBytes(f); } catch { return { name: `${f.name} is a real ${extOf(f.name).toUpperCase()}`, ok: false, detail: 'it is damaged or cut off' }; } }
function readBytes(f: MadeFile): FileCheck {
  const b = f.data, e = extOf(f.name); const say = (ok: boolean, detail: string) => ({ name: `${f.name} is a real ${e.toUpperCase() || 'file'}`, ok, detail: ok ? `${detail}${detail ? ', ' : ''}${size(b.length)}` : detail });
  if (!TYPES[e]) return say(false, `files of the kind ".${e}" cannot be saved`); if (!b.length) return say(false, 'it is empty'); if (b.length > 25 * 1048576) return say(false, 'it is larger than 25 MB; make it shorter or smaller');
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength); const text = isText(e) ? new TextDecoder().decode(b) : ''; if (isText(e) && text.includes('\u0000')) return say(false, 'a text file cannot contain binary data');
  switch (e) {
    case 'png': return say(b[0] === 0x89 && starts(b, 'PNG', 1), `${view.getUint32(16)}×${view.getUint32(20)} pixels`);
    case 'jpg': case 'jpeg': return say(b[0] === 0xff && b[1] === 0xd8, 'picture'); case 'webp': return say(starts(b, 'RIFF') && starts(b, 'WEBP', 8), 'picture');
    case 'gif': { let n = 0; for (let i = 0; i < b.length - 8; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4) n++; return say(starts(b, 'GIF89a') && n > 0, `${view.getUint16(6, true)}×${view.getUint16(8, true)} pixels, ${n} pictures`); }
    case 'mp4': return say(starts(b, 'ftyp', 4), 'video'); case 'webm': return say(b[0] === 0x1a && b[1] === 0x45, 'video'); case 'mp3': return say(starts(b, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0), 'sound'); case 'wav': return say(starts(b, 'RIFF') && starts(b, 'WAVE', 8), 'sound');
    case 'mid': return say(starts(b, 'MThd') && b.length > 40, `${view.getUint16(10)} tracks`); case 'pdf': { const n = (new TextDecoder('latin1').decode(b).match(/\/Type\s*\/Page\b(?!s)/g) || []).length; return say(starts(b, '%PDF-') && n > 0, `${n} page${n === 1 ? '' : 's'}`); }
    case 'zip': case 'epub': return say(b[0] === 0x50 && b[1] === 0x4b, 'archive'); case 'glb': return say(starts(b, 'glTF') && view.getUint32(8, true) === b.length, '3D object');
    case 'stl': { if (b.length < 134) return say(false, 'there is no shape in it'); const n = view.getUint32(80, true); return say(b.length === 84 + n * 50, `${n} triangles`); }
    case 'json': case 'geojson': try { JSON.parse(text); return say(true, 'can be read'); } catch (x) { return say(false, `it is not valid JSON: ${String((x as Error).message).slice(0, 90)}`); }
    case 'csv': { const rows = csvRows(text), n = rows[0]?.length ?? 0, odd = rows.findIndex((r) => r.length !== n); return say(rows.length > 1 && odd < 0, odd >= 0 ? `row ${odd + 1} has ${rows[odd].length} columns instead of ${n}` : `${rows.length - 1} rows, ${n} columns`); }
    case 'ics': { const n = (text.match(/BEGIN:VEVENT/g) || []).length, d = (text.match(/^DTSTART[^:\n]*:\d{8}/gm) || []).length, u = (text.match(/^UID:/gm) || []).length; return say(/^BEGIN:VCALENDAR/.test(text) && /END:VCALENDAR\s*$/.test(text) && n > 0 && d >= n && u >= n, n && d >= n && u >= n ? `${n} event${n === 1 ? '' : 's'}` : `calendar files need VCALENDAR, and a UID and DTSTART in each event (${n} events, ${d} starts, ${u} UIDs)`); }
    case 'vcf': return say(/^BEGIN:VCARD/.test(text) && /\nFN[:;]/.test(text) && /END:VCARD\s*$/.test(text), /\nFN[:;]/.test(text) ? 'contact' : 'a contact needs BEGIN:VCARD, FN and END:VCARD');
    case 'dxf': return say(/SECTION[\s\S]*ENTITIES[\s\S]*EOF\s*$/.test(text), 'drawing'); case 'srt': return say(/\d\d:\d\d:\d\d,\d{3} --> \d\d:\d\d:\d\d,\d{3}/.test(text), 'subtitles');
    default: return say(text.trim().length > 0 || !isText(e), isText(e) ? `${text.trim().split(/\s+/).length} words` : '');
  }
}
export function csvRows(t: string): string[][] { const rows: string[][] = [[]]; let cur = '', q = false; const s = t.replace(/\r\n?/g, '\n').replace(/\n+$/, ''); const line = s.slice(0, s.indexOf('\n') < 0 ? undefined : s.indexOf('\n')); const cut = (line.match(/;/g) || []).length > (line.match(/,/g) || []).length ? ';' : ','; for (let i = 0; i < s.length; i++) { const c = s[i]; if (q) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; } else if (c === '"') q = true; else if (c === cut) { rows[rows.length - 1].push(cur); cur = ''; } else if (c === '\n') { rows[rows.length - 1].push(cur); cur = ''; rows.push([]); } else cur += c; } rows[rows.length - 1].push(cur); return rows; }

/** Opens the file with the browser's own player or reader where there is one. */
export async function checkFile(f: MadeFile): Promise<FileCheck> {
  const first = checkBytes(f); if (!first.ok) return first; const e = extOf(f.name); const blob = new Blob([f.data as BlobPart], { type: f.type }); const bad = (detail: string): FileCheck => ({ ...first, ok: false, detail });
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(e)) { try { const i = await createImageBitmap(blob); const r = { ...first, detail: /×/.test(first.detail) ? first.detail : `${i.width}×${i.height} pixels, ${first.detail}` }; i.close(); return r; } catch { return bad('the browser cannot open this picture'); } }
  if (['svg', 'xml', 'kml', 'gpx'].includes(e)) { const d = new DOMParser().parseFromString(new TextDecoder().decode(f.data), 'text/xml'); return d.querySelector('parsererror') ? bad('its code is not valid') : first; }
  if (['mp4', 'webm'].includes(e)) { const v = document.createElement('video'); v.muted = true; v.preload = 'auto'; const url = URL.createObjectURL(blob); try { await new Promise<void>((ok, no) => { v.onloadeddata = () => ok(); v.onerror = () => no(new Error('x')); setTimeout(() => no(new Error('slow')), 15_000); v.src = url; }); return Number.isFinite(v.duration) && v.duration > 0 && v.videoWidth > 0 ? { ...first, detail: `${v.videoWidth}×${v.videoHeight}, ${v.duration.toFixed(1)} s, ${first.detail.replace('video, ', '')}` } : bad('the browser cannot play this video'); } catch { return bad('the browser cannot play this video'); } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); } }
  if (['mp3', 'wav'].includes(e)) { try { const a = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(f.data.slice().buffer as ArrayBuffer); const h = hear(Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i)), a.sampleRate); return h.peak < 0.004 ? bad('it is silent') : { ...first, detail: `${h.seconds.toFixed(1)} s, ${first.detail.replace('sound, ', '')}` }; } catch { return bad('the browser cannot play this sound'); } }
  return first;
}
