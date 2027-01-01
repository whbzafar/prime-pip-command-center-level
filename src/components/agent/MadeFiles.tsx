import React, { useEffect, useMemo } from 'react';
import { extOf, isText, type MadeFile } from '../../utils/maker/check';

/** How finished files are shown, for Prime Creator and for the main screen. */
export const KIND: Record<string, string> = { png: 'Picture', jpg: 'Picture', jpeg: 'Picture', webp: 'Picture', gif: 'Animated GIF', svg: 'Vector picture', pdf: 'PDF', mp4: 'Video', webm: 'Video', mp3: 'Sound', wav: 'Sound', mid: 'MIDI notes', glb: '3D object', stl: '3D print', zip: 'Archive', epub: 'E-book', ics: 'Calendar', csv: 'Table', vcf: 'Contact', html: 'Web page', dxf: 'Cutting plan', srt: 'Subtitles' };
export const bytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);

export function useUrls(files: MadeFile[]) { const urls = useMemo(() => files.map((f) => URL.createObjectURL(new Blob([f.data as BlobPart], { type: f.type }))), [files]); useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]); return urls; }
export const Preview: React.FC<{ f: MadeFile; url: string; stand?: string }> = ({ f, url, stand }) => {
  const e = extOf(f.name), box = 'mx-auto max-h-[560px] max-w-full rounded-xl';
  if (/^(?:png|jpe?g|webp|gif|svg)$/.test(e)) return <img src={url} alt={f.name} className={box} data-testid="pc-image" />; if (/^(?:mp4|webm)$/.test(e)) return <video src={url} controls playsInline className={`${box} bg-black`} data-testid="pc-video" />; if (/^(?:mp3|wav)$/.test(e)) return <audio src={url} controls className="w-full" data-testid="pc-audio" />;
  if (e === 'pdf') return <iframe title={f.name} src={url} className="h-[560px] w-full rounded-xl bg-white" />; if (stand) return <figure><img src={stand} alt={`Picture of ${f.name}`} className={box} /><figcaption className="mt-1 text-center text-xs text-slate-400">Picture of the object. Download {f.name} to use it.</figcaption></figure>;
  if (isText(e)) return <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap rounded-xl bg-black/40 p-3 text-xs text-slate-200">{new TextDecoder().decode(f.data).slice(0, 6000)}</pre>; return <p className="rounded-xl bg-black/30 p-6 text-center text-sm text-slate-300">{KIND[e] ?? 'File'}: {f.name}. Download it to open it.</p>;
};
