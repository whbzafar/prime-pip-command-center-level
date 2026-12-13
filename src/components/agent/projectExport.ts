import { filesOf, verdict, type Output, type Result } from './projectFlowEngine';

type Entry = { kind: Output; result: Result };
export async function exportProject(entries: Entry[], root: FileSystemDirectoryHandle, signal: AbortSignal) {
  const folder = 'Prime-' + crypto.randomUUID();
  const dir = await root.getDirectoryHandle(folder, { create: true });
  const log: { file: string; bytes: number; sha256: string; status: string }[] = [];
  async function write(name: string, data: Blob) {
    signal.throwIfAborted();
    const handle = await dir.getFileHandle(name, { create: true });
    const out = await handle.createWritable();
    await data.stream().pipeTo(out, { signal });
    return handle.getFile();
  }
  async function digest(blob: Blob) {
    const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(hash), (n) => n.toString(16).padStart(2, '0')).join('');
  }
  for (const entry of entries) {
    for (const [key, id] of filesOf(entry.result)) {
      signal.throwIfAborted();
      const url = '/api/agent/core/artifacts/' + encodeURIComponent(id) + '/file?download=1';
      const res = await fetch(url, {
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
      });
      if (!res.ok || !res.headers.get('content-disposition')?.startsWith('attachment'))
        throw Error('Download unavailable. Check Work Center.');
      const disposition = res.headers.get('content-disposition') || '';
      const ext =
        disposition.match(
          /\.(png|jpg|jpeg|webp|svg|mp4|mp3|wav|pdf|xlsx|pptx|docx|html|zip|md|txt|srt|glb|stl|obj|mid|json)$/i,
        )?.[1] || 'bin';
      const file =
        entry.kind + '-' + (log.length + 1) + '-' + key.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) + '.' + ext;
      const data = await res.blob();
      if (!data.size) throw Error('Empty download. Check Work Center.');
      const hash = await digest(data);
      const saved = await write(file, data);
      if (saved.size !== data.size || (await digest(saved)) !== hash)
        throw Error('Saved file did not match the download.');
      log.push({ file, bytes: data.size, sha256: hash, status: verdict(entry.result) });
    }
  }
  if (!log.length) throw Error('No downloads yet.');
  await write('manifest.json', new Blob([JSON.stringify(log, null, 2)], { type: 'application/json' }));
  return { folder, count: log.length };
}
