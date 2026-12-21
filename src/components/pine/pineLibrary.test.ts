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

it('auto-applies trial SBT and clears it at the server deadline',async()=>{
  vi.resetModules();
  vi.useFakeTimers();
  try {
    const {loadLibrary,pineLib}=await import('./pineLibrary');
    const fetchScripts=vi.fn()
      .mockResolvedValueOnce(Response.json({ok:true,sbtGranted:true,sbtTrialEndsAt:1801000,serverTime:1000,
        scripts:[{id:'trial',name:'Prime Pip SBT',updatedAt:1}]}))
      .mockResolvedValue(Response.json({ok:true,scripts:[]}));
    vi.stubGlobal('fetch',fetchScripts);
    await loadLibrary(true,true);
    expect(fetchScripts).toHaveBeenCalledWith('/api/pine/scripts/trial?prepare=sbt',expect.objectContaining({method:'POST'}));
    await vi.advanceTimersByTimeAsync(1799999);
    expect(pineLib.get().shown).toContain('trial');
    await vi.advanceTimersByTimeAsync(1);
    expect(pineLib.get().shown).not.toContain('trial');
    expect(pineLib.get().sbtTrialDeadline).toBeNull();
  } finally { vi.useRealTimers(); vi.unstubAllGlobals(); }
});
