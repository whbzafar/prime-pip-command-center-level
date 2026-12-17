// A tiny scripted stand-in for an AI model (OpenAI-compatible endpoint), used ONLY to test Prime Operator end to end
// without a real model key. It follows a fixed script chosen by a keyword in the goal; it is not intelligence and proves
// the plumbing (planning loop, tools, steering, stop, approvals, safety refusals), not model quality.
// Run: PORT=4455 node e2e/fake-llm.mjs   then start Prime with LOCAL_LLM_URL=http://127.0.0.1:4455/v1/chat/completions
import http from 'node:http';
const PORT = +(process.env.PORT || 4455); let calls = 0;
const reply = (json) => ({ choices: [{ message: { role: 'assistant', content: JSON.stringify(json) } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
const act = (tool, args, thought = 'next step') => ({ thought, action: { tool, args } }); const fin = (answer) => ({ thought: 'done', final: { answer } });
async function decide(system, prompt) {
  if (!/Prime Operator/.test(system || '')) return {};
  const goal = (prompt.match(/GOAL \(from the person\): ([^\n]*)/) || [])[1] || ''; const seen = (t) => prompt.includes(`RESULT of ${t}`); const steered = /FROM THE PERSON \(new/.test(prompt);
  if (/STOPME/.test(goal)) { await new Promise((r) => setTimeout(r, 12000)); return act('calculate', { expression: '1+1' }); }
  if (/WAIT/.test(goal)) { if (steered) return fin(`Steered: ${(prompt.match(/FROM THE PERSON \(new[^\n]*\n- ([^\n]*)/) || [])[1] || ''}`); await new Promise((r) => setTimeout(r, 4000)); return act('calculate', { expression: '1+1' }); }
  if (/CALC/.test(goal)) return seen('calculate') ? fin('12 times 12 is 144 (from the calculator).') : act('calculate', { expression: '12*12' });
  if (/READPRIV/.test(goal)) return seen('read_url') ? fin('That page was refused because it is on a private network.') : act('read_url', { url: 'https://127.0.0.1/admin' });
  if (/DOC/.test(goal)) return seen('make_document') ? fin('Saved the document.') : act('make_document', { title: 'E2E Plan', markdown: '# Plan\n- one\n- two', format: 'md' });
  return fin('Nothing to do.');
}
http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => { b += d; }); req.on('end', async () => {
    calls++; try { const j = JSON.parse(b || '{}'); const sys = (j.messages || []).find((m) => m.role === 'system')?.content || ''; const user = (j.messages || []).filter((m) => m.role === 'user').pop()?.content || ''; const out = await decide(sys, typeof user === 'string' ? user : ''); res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(reply(out))); }
    catch (e) { res.writeHead(500); res.end(String(e)); }
  });
}).listen(PORT, '127.0.0.1', () => console.log(`fake llm on ${PORT}`));
