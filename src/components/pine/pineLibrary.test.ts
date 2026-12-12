import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../utils/authClient', () => ({ getStoredToken: () => null, getStoredUser: () => ({ id: 'subscriber' }) }));

afterEach(() => vi.unstubAllGlobals());

describe('private indicator library', () => {
  it('recovers when the origin briefly returns a page instead of JSON', async () => {
    vi.resetModules();
    const { loadLibrary, pineLib } = await import('./pineLibrary');
    const script = { id: 'sbt', name: 'Prime Pip SBT', overlay: true, updatedAt: 1 };
    const fetchScripts = vi.fn()
      .mockResolvedValueOnce(new Response('<html>Restarting</html>'))
      .mockResolvedValueOnce(Response.json({ ok: true, scripts: [script] }));
    vi.stubGlobal('fetch', fetchScripts);

    await loadLibrary();
    await loadLibrary();

    expect(fetchScripts).toHaveBeenCalledTimes(2);
    expect(pineLib.get()).toMatchObject({ error: null, scripts: [script] });
  });

  it('treats a rejected session as final and drops the previous private library', async () => {
    vi.resetModules();
    const { loadLibrary, pineLib } = await import('./pineLibrary');
    const fetchScripts = vi.fn()
      .mockResolvedValueOnce(Response.json({ ok: true, isAdmin: true, scripts: [{ id: 'sbt', name: 'Prime Pip SBT', source: 'private fixture' }] }))
      .mockResolvedValueOnce(Response.json({ ok: false, error: 'Please sign in to use indicators.' }, { status: 401 }));
    vi.stubGlobal('fetch', fetchScripts);

    await loadLibrary();
    await loadLibrary(true);

    expect(fetchScripts).toHaveBeenCalledTimes(2);
    expect(pineLib.get()).toMatchObject({ error: 'Please sign in to use indicators.', isAdmin: false, scripts: [] });
  });
});
