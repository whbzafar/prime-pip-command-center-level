/**
 * Lets the server keep reading its own data feeds after the repository went private.
 * With PPFX_DATA_TOKEN (a fine-grained, read-only "Contents" token for this repository only) or the
 * GITHUB_TOKEN of a workflow, requests to this repository's raw files and release assets are signed.
 * Without a token nothing changes. The token is only ever sent to GitHub.
 */
const REPO = 'whbzafar/prime-pip-command-center-level';
const RAW = `https://raw.githubusercontent.com/${REPO}/`;
const DOWNLOAD = `https://github.com/${REPO}/releases/download/`;

export function withPrivateRepo(base: typeof fetch, token: () => string): typeof fetch {
  return (async (input: any, init?: any) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input?.url;
    const key = token();
    if (!key || typeof url !== 'string' || !(url.startsWith(RAW) || url.startsWith(DOWNLOAD))) return base(input, init);
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${key}`);
    if (url.startsWith(RAW)) return base(url, { ...init, headers });
    // Private release assets can only be downloaded through the API.
    const [tag, name] = url.slice(DOWNLOAD.length).split(/[?#]/)[0].split('/').map(decodeURIComponent);
    if (!headers.has('User-Agent')) headers.set('User-Agent', 'primepipfx');
    headers.set('Accept', 'application/vnd.github+json');
    const release = await base(`https://api.github.com/repos/${REPO}/releases/tags/${encodeURIComponent(tag)}`, { headers, signal: init?.signal });
    if (!release.ok) return release;
    const asset = ((await release.json()) as any).assets?.find((a: any) => a.name === name);
    if (!asset) return new Response(null, { status: 404 });
    headers.set('Accept', 'application/octet-stream');
    return base(asset.url, { ...init, headers });
  }) as typeof fetch;
}

globalThis.fetch = withPrivateRepo(globalThis.fetch.bind(globalThis), () => (process.env.PPFX_DATA_TOKEN || process.env.GITHUB_TOKEN || '').trim());
