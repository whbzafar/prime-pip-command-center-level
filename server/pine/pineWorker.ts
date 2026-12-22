/** Worker thread: runs Pine scripts off the main event loop so the rest of the server stays responsive. */
import { parentPort } from 'worker_threads';
import { prepareDisplaySchema, runScriptInProcess } from './pineRunner';

parentPort?.on('message', async (msg: { id: number; input?: any; prepareSource?: string }) => {
  let out: any;
  try { out = typeof msg.prepareSource === "string"
    ? {ok:true, model:await prepareDisplaySchema(msg.prepareSource), ms:0}
    : await runScriptInProcess(msg.input); } catch (err: any) { out = { ok: false, error: String(err?.message || err), ms: 0 }; }
  parentPort!.postMessage({ id: msg.id, out });
});
