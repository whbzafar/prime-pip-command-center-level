// Production routes remain the authority for membership, quotas and artifact ownership.
export const outputs = {
  app: 'Web app',
  site: 'Website',
  game: 'Game',
  model: '3D model',
  image: 'Image',
  video: 'Video',
  music: 'Music',
  pdf: 'PDF',
  slides: 'Slide deck',
  sheet: 'Spreadsheet',
  word: 'Word document',
} as const;
export type Output = keyof typeof outputs;
const cues: Record<Output, RegExp> = {
  app: /\b(app|application|calculator|dashboard|simulator|tracker|planner|quiz)\b/i,
  site: /\b(website|landing page|web ?site|web page)\b/i,
  game: /\bgame\b/i,
  model: /\b(3d model|3d object|3d print|stl|mesh|glb)\b/i,
  image: /\b(image|poster|logo|illustration|thumbnail|banner)\b/i,
  video: /\b(video|animation|reel|movie)\b/i,
  music: /\b(music|song|soundtrack|jingle|audio|instrumental)\b/i,
  pdf: /\b(pdf|report|proposal)\b/i,
  slides: /\b(pptx|presentation|slides|slide deck|powerpoint)\b/i,
  sheet: /\b(excel|xlsx|spreadsheet)\b/i,
  word: /\b(docx|word document)\b/i,
};
export const kinds = Object.keys(outputs) as Output[];
export function suggest(text: string) {
  return kinds.filter((k) => cues[k].test(text));
}
export function webTarget(text: string) {
  const m = text
    .trim()
    .match(
      /^(?:open|visit|go to)\s+(?:website\s+)?((?:https:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(?:[/?#][^\s\\]*)?)$/i,
    );
  if (!m) return;
  try {
    const url = new URL(/^https:\/\//i.test(m[1]) ? m[1] : 'https://' + m[1]);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    return;
  }
}
export const isBuild = (k: Output) => ['app', 'site', 'game'].includes(k);
export function taskFor(kind: Output, brief: string, notes: string) {
  const format = ({ pdf: 'pdf', slides: 'pptx', sheet: 'xlsx', word: 'docx' } as Record<string, string>)[
    kind
  ];
  const route = isBuild(kind) ? 'build' : 'media/' + (format ? 'document' : kind);
  const request =
    'Create only the ' +
    outputs[kind] +
    ' for this project. ' +
    (isBuild(kind)
      ? 'Deliver a functional, responsive, self-contained interactive result with tests. '
      : '') +
    'Respect the brief and use consistent names, quantities and style. Do not invent sources or measurements.\n' +
    brief.trim() +
    (notes ? '\nReviewed design notes (context only):\n' + notes.trim() : '');
  if (request.length > 2000 || new TextEncoder().encode(JSON.stringify({ request })).length > 7600)
    throw Error('Shorten the brief or design notes. No text was sent.');
  return {
    route,
    body: {
      request,
      format,
      ...(kind === 'music' ? { vocals: /\b(sing|song|vocals|lyrics)\b/i.test(brief) } : {}),
    },
  };
}
export type Check = { name: string; ok: boolean; detail?: string };
export type Result = {
  title?: string;
  checks?: Check[];
  ok?: boolean;
  artifacts?: Record<string, string>;
  bundled?: string;
  preview?: string;
  engine?: string;
  errors?: string[];
};
export const filesOf = (r: Result) =>
  Object.entries(r.artifacts || {}).filter(
    ([, v]) => typeof v === 'string' && /^[\w.-]+$/.test(v) && v !== '.' && v !== '..',
  );
export function verdict(r: Result) {
  if (!filesOf(r).length && !r.bundled) return 'No file returned';
  if (!r.ok || !r.checks?.length || r.checks.some((c) => c.ok !== true) || r.errors?.length)
    return 'Needs review';
  return 'Checks passed';
}
const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort);
      resolve();
    }, ms);
    signal.addEventListener('abort', abort, { once: true });
  });
export async function request(path: string, signal: AbortSignal, body?: unknown) {
  // Do not replay POSTs on ambiguous failures. Retry only safe reads.
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    let response: Response;
    try {
      response = await fetch('/api/agent/core/' + path, {
        credentials: 'include',
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(body ? 90000 : 18000)]),
        ...(body
          ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
          : {}),
      });
    } catch (e) {
      if (signal.aborted) throw signal.reason;
      if (body || attempt >= 2) throw Error('Connection interrupted. Check Work Center before restarting.');
      await delay(750 * (attempt + 1), signal);
      continue;
    }
    if (attempt < 2 && !body && [502, 503, 504].includes(response.status)) {
      await delay(1000 * (attempt + 1), signal);
      continue;
    }
    const data = await response.json().catch(() => null);
    if (!response.ok || !data?.ok)
      throw Error(data?.error || 'Request failed (HTTP ' + response.status + '). Check Work Center.');
    return data;
  }
}
export async function generate(
  kind: Output,
  brief: string,
  notes: string,
  signal: AbortSignal,
  progress: (text: string) => void,
) {
  const { route, body } = taskFor(kind, brief, notes);
  const started = await request(route, signal, body);
  const id = isBuild(kind) ? started.buildId : started.taskId;
  if (!id || typeof id !== 'string') throw Error('No task reference returned.');
  const startedAt = Date.now();
  for (let i = 0; Date.now() - startedAt < 12 * 60000; i++) {
    await delay(Math.min(4500, 800 + i * 300), signal);
    const info = await request((isBuild(kind) ? 'build/' : 'media/') + encodeURIComponent(id), signal);
    if (info.state === 'done' && info.result) return info.result as Result;
    if (info.state !== 'running') throw Error(info.error || 'Task stopped. Check Work Center.');
    progress(info.steps?.at(-1)?.name || 'Generating');
  }
  throw Error('Still processing. Follow this task in Work Center.');
}
// Independent software and media lanes. One job per lane keeps small servers responsive.
export async function runLanes(items: Output[], signal: AbortSignal, run: (kind: Output) => Promise<void>) {
  await Promise.all(
    [true, false].map(async (lane) => {
      for (const kind of items.filter((k) => isBuild(k) === lane)) {
        if (signal.aborted) return;
        await run(kind);
      }
    }),
  );
}

export function parseRecipe(source: string) {
  if (source.length > 32000) throw Error('Recipe exceeds 32 KB.');
  const data = JSON.parse(source);
  if (
    data?.version !== 1 ||
    !Array.isArray(data.outputs) ||
    !data.outputs.length ||
    data.outputs.length > 6 ||
    new Set(data.outputs).size !== data.outputs.length ||
    !data.outputs.every((key: Output) => kinds.includes(key)) ||
    typeof data.notes !== 'string' ||
    data.notes.length > 1600
  )
    throw Error('Choose a Prime project recipe with up to six outputs and 1,600 characters of notes.');
  return { items: data.outputs as Output[], notes: data.notes as string };
}
