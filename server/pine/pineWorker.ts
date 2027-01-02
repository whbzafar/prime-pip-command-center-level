/** Worker thread: runs Pine scripts off the main event loop so the rest of the server stays responsive. */
import { parentPort } from 'worker_threads';
import os from 'node:os';
import { prepareDisplaySchema, runScriptInProcess } from './pineRunner';

// On Linux a priority belongs to the thread that asks for it. Indicator work then uses whatever processor time is left, and a page,
// a price or a sign-in no longer waits behind a long calculation on the single small core of the free server.
try { os.setPriority(0, 10); } catch { /* not allowed here: normal priority */ }

parentPort?.on('message', async (msg: { id: number; input?: any; prepareSource?: string }) => {
  let out: any;
  try { out = typeof msg.prepareSource === "string"
    ? {ok:true, model:await prepareDisplaySchema(msg.prepareSource), ms:0}
    : await runScriptInProcess(msg.input); } catch (err: any) { out = { ok: false, error: String(err?.message || err), ms: 0 }; }
  parentPort!.postMessage({ id: msg.id, out });
});
