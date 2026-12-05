import type { Attachment } from './liveSession';

/** Turns files a student picks into something the agent can read. Images are shrunk, PDFs go as-is, Word/Excel/text become plain text. */
export const MAX_FILES = 4;
const MAX_BYTES = 12 * 1024 * 1024;
export const ACCEPT = 'image/*,.pdf,.txt,.md,.csv,.tsv,.json,.log,.xml,.html,.docx,.xlsx,.xls,.mq4,.mq5,.pine,.py,.js,.ts';

const b64 = (buf: ArrayBuffer) => { let s = ''; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const textFile = (name: string, text: string): Attachment => ({ name, mime: 'text/plain', data: btoa(unescape(encodeURIComponent(`File: ${name}\n\n${text.slice(0, 400_000)}`))) });

async function shrink(file: File): Promise<Attachment> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error('This image could not be opened.')); i.src = url; });
    const k = Math.min(1, 1800 / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return { name: file.name, mime: 'image/jpeg', data: c.toDataURL('image/jpeg', 0.88).split(',')[1] };
  } finally { URL.revokeObjectURL(url); }
}

export async function readAttachment(file: File): Promise<Attachment> {
  if (file.size > MAX_BYTES) throw new Error(`${file.name} is larger than 12 MB.`);
  const n = file.name.toLowerCase(); const t = file.type;
  if (t.startsWith('image/')) return shrink(file);
  if (t === 'application/pdf' || n.endsWith('.pdf')) return { name: file.name, mime: 'application/pdf', data: b64(await file.arrayBuffer()) };
  if (n.endsWith('.docx')) {
    const JSZip = (await import('jszip')).default; const z = await JSZip.loadAsync(await file.arrayBuffer());
    const xml = await z.file('word/document.xml')?.async('string'); if (!xml) throw new Error(`${file.name} is not a readable Word file.`);
    return textFile(file.name, xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
  }
  if (n.endsWith('.xlsx') || n.endsWith('.xls')) {
    const X = await import('xlsx'); const wb = X.read(await file.arrayBuffer(), { type: 'array' });
    return textFile(file.name, wb.SheetNames.slice(0, 8).map((s) => `## Sheet: ${s}\n${X.utils.sheet_to_csv(wb.Sheets[s])}`).join('\n\n'));
  }
  if (t.startsWith('text/') || /\.(txt|md|csv|tsv|json|log|xml|html|mq4|mq5|pine|py|js|ts)$/.test(n)) return textFile(file.name, await file.text());
  throw new Error(`${file.name}: this file type is not supported. Use an image, PDF, Word, Excel, CSV or text file.`);
}
