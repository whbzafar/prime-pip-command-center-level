/**
 * Builds Prime's library of working methods: data/prime-methods.txt (the texts) and data/prime-methods.json (what each is for and where it starts).
 *   node scripts/build-prime-methods.mjs <folder of github.com/affaan-m/ecc>
 * Taken from ECC (MIT; some parts Apache-2.0), shortened: parts about other tools, installing and selling are left out. Prime's own methods come from
 * scripts/prime-own-methods.md. Nothing in these texts is ever run; they are reading material for the AI models.
 */
import fs from 'node:fs';
import path from 'node:path';
const root = process.argv[2]; if (!root || !fs.existsSync(path.join(root, 'skills'))) { console.error('Give the folder of the ECC project.'); process.exit(1); }
const PICK = {
  design: 'accessibility frontend-a11y frontend-design-direction make-interfaces-feel-better design-system motion-foundations motion-patterns frontend-slides brand-discovery liquid-glass-design',
  code: 'api-design backend-patterns coding-standards error-handling hexagonal-architecture frontend-patterns react-patterns react-performance react-testing react-native-patterns vue-patterns nextjs-turbopack nuxt4-patterns angular-developer typescript-patterns vite-patterns nestjs-patterns python-patterns python-testing fastapi-patterns django-patterns django-security django-tdd golang-patterns golang-testing rust-patterns rust-testing cpp-coding-standards cpp-testing dotnet-patterns csharp-testing java-coding-standards springboot-patterns springboot-security kotlin-patterns kotlin-coroutines-flows android-clean-architecture compose-multiplatform-patterns dart-flutter-patterns swiftui-patterns swift-concurrency-6-2 laravel-patterns laravel-security rails-patterns rails-security perl-patterns godot-patterns godot-testing git-workflow e2e-testing tdd-workflow latency-critical-systems click-path-audit data-scraper-agent regex-vs-llm-structured-text i18n-sync mcp-server-patterns architecture-decision-records',
  data: 'postgres-patterns mysql-patterns redis-patterns clickhouse-io prisma-patterns database-migrations mle-workflow ml-adoption-playbook pytorch-patterns recsys-pipeline-architect data-throughput-accelerator dashboard-builder metric-reconciliation cost-aware-llm-pipeline',
  systems: 'docker-patterns deployment-patterns kubernetes-patterns terraform-patterns homelab-network-setup homelab-pihole-dns homelab-wireguard-vpn homelab-vlan-segmentation network-interface-health network-config-validation production-audit',
  security: 'security-review web-perimeter-owasp-2025-audit agent-security-hardening defi-amm-security evm-token-decimals llm-trading-agent-security',
  writing: 'article-writing brand-voice content-engine crosspost',
  growth: 'marketing-campaign seo short-video-distribution market-research competitive-platform-analysis benchmark-methodology competitive-report-structure investor-materials investor-outreach product-lens product-capability intent-driven-development',
  research: 'deep-research research-ops scientific-thinking-literature-review scientific-thinking-scholar-evaluation scientific-db-openalex-database scientific-db-pubmed-database search-first',
  thinking: 'council loop-design-check agent-architecture-audit iterative-retrieval prediction-market-risk-review',
  media: 'manim-video remotion-video-creation video-editing',
  operations: 'customs-trade-compliance logistics-exception-management inventory-demand-planning production-scheduling quality-nonconformance energy-procurement returns-reverse-logistics carrier-relationship-management',
};
const AGENTS = { code: 'code-reviewer code-architect code-simplifier typescript-reviewer react-reviewer python-reviewer java-reviewer go-reviewer rust-reviewer cpp-reviewer csharp-reviewer kotlin-reviewer php-reviewer ruby-reviewer swift-reviewer vue-reviewer flutter-reviewer gdscript-reviewer performance-optimizer silent-failure-hunter', data: 'database-reviewer mle-reviewer rag-pipeline-reviewer', security: 'security-reviewer', systems: 'network-architect network-troubleshooter homelab-architect', design: 'a11y-architect', growth: 'marketing-agent seo-specialist', thinking: 'architect planner' };
const DROP_PART = /when (to|not to) (use|activate)|when not|related|install|see also|^source|references?$|untrusted|prompt defense|hooks?\b|integration with|output contract for|environment setup|configuration$|troubleshooting the|agent support|reading source pages|tools?$|mcp|escalation cap|invocation|attribution/i;
const DROP_LINE = /\b(ECC|MCP|Claude|Codex|Cursor|OpenCode|subagents?|sub-agents?|firecrawl|Anthropic|OpenAI|Gemini|GPT|slash command|SKILL\.md|npx |community PR|salvaged|#\d{3,}|\.claude)\b|run `[a-z-]+` first|delegate to `|`[a-z]+(-[a-z]+)+` (skill|agent)|use `(market-research|brand-voice|content-engine|crosspost)`/i;
function clean(text, code) {
  const body = text.replace(/^---\n[\s\S]*?\n---\n/, ''); const parts = []; let cur = { h: '', depth: 0, lines: [] }, fence = false;
  for (const l of body.split('\n')) { if (/^\s*(```|~~~)/.test(l)) fence = !fence; const m = !fence && /^(#{1,5})\s+(.*)$/.exec(l); if (m) { parts.push(cur); cur = { h: m[2].trim(), depth: m[1].length, lines: [] }; } else cur.lines.push(l); } parts.push(cur);
  let skip = 0; const out = [];
  for (const p of parts) {
    if (skip && p.depth > skip) continue; skip = 0; if (p.h && DROP_PART.test(p.h.replace(/[`*]/g, ''))) { skip = p.depth; continue; }
    let t = p.lines.join('\n').replace(/```[^\n]*\n([\s\S]*?)```/g, (all, inside) => { const n = inside.split('\n').length; return DROP_LINE.test(inside) || n > (code ? 34 : 16) || (/^(bash|sh|shell|powershell)/.test(all.slice(3)) && !code) ? '' : all; });
    t = t.split('\n').filter((l) => !DROP_LINE.test(l)).map((l) => l.replace(/\s+$/, '').replace(/\[([^\]]+)\]\((?!https?:)[^)]*\)/g, '$1')).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (!t && !(p.depth <= 2 && p.h)) continue; if (p.depth === 1 && !out.length) { if (t) out.push(t); continue; } if (p.h && DROP_LINE.test(p.h)) continue; out.push(`${p.h ? `${'#'.repeat(Math.max(2, p.depth))} ${p.h}\n` : ''}${t}`.trim());
  }
  return out.filter((x, i) => !(/^#+ [^\n]*$/.test(x) && (!out[i + 1] || (/^(#+)/.exec(out[i + 1])?.[1].length ?? 9) <= /^#+/.exec(x)[0].length))).join('\n\n').slice(0, 16_000);
}
const front = (t) => { const fm = /^---\n([\s\S]*?)\n---/.exec(t)?.[1] ?? ''; const d = /^description:\s*([\s\S]+?)(?=\n[A-Za-z][\w-]*:|$(?![\s\S]))/m.exec(fm)?.[1] ?? ''; return { about: d.replace(/^[>|]-?\s*/, '').replace(/\s+/g, ' ').replace(/^"|"$/g, '').trim(), licence: /license:\s*(\S+)/.exec(fm)?.[1] ?? 'MIT' }; };
const title = (id) => id.replace(/-/g, ' ').replace(/\b(api|seo|ui|css|sql|tdd|e2e|i18n|a11y|mle|mcp|defi|evm|amm|owasp|rag|vpn|dns|vlan|llm)\b/g, (x) => x.toUpperCase()).replace(/^./, (x) => x.toUpperCase()).replace(/youtube/i, 'YouTube').replace(/^mle\b/i, 'MLE').replace(/javascript/i, 'JavaScript').replace(/typescript/i, 'TypeScript');
const tidy = (s) => s.split(/(?<=[.!?])\s+/).filter((x) => !DROP_LINE.test(x)).join(' ').replace(/\bECC\b[- ]?(specific)?\s*/g, '').slice(0, 320);
const rows = []; const seen = new Set();
const add = (id, group, text, from, licence, about) => { if (seen.has(id)) throw new Error(`twice: ${id}`); seen.add(id); if (text.length < 500) { console.warn(`left out, too little remains: ${id} (${text.length})`); return; } if (about.length < 25) about = (text.replace(/^#+ .*$/gm, '').trim().split('\n')[0] || title(id)).replace(/[*`]/g, '').slice(0, 300); if (about.length < 25) about = `${title(id)}: ${[...text.matchAll(/^#{2,3} (.+)$/gm)].slice(0, 6).map((m) => m[1]).join(', ')}`; rows.push({ id, name: title(id), group, about, from, licence, text }); };
const allowed = new Set(['MIT', 'Apache-2.0']);
for (const [group, ids] of Object.entries(PICK)) for (const id of ids.split(' ')) { const t = fs.readFileSync(path.join(root, 'skills', id, 'SKILL.md'), 'utf8').replace(/\r/g, ''); const f = front(t); if (!allowed.has(f.licence)) throw new Error(`${id}: licence ${f.licence}`); add(id, group, clean(t, ['code', 'data', 'systems', 'security', 'design'].includes(group)), 'ECC', f.licence, tidy(f.about)); }
for (const [group, ids] of Object.entries(AGENTS)) for (const id of ids.split(' ')) { const t = fs.readFileSync(path.join(root, 'agents', `${id}.md`), 'utf8').replace(/\r/g, ''); const f = front(t); add(id, group, clean(t, true), 'ECC', 'MIT', tidy(f.about)); }
for (const part of fs.readFileSync(new URL('./prime-own-methods.md', import.meta.url), 'utf8').split(/^# /m).slice(1)) { const [head, ...rest] = part.split('\n'); const [id, group] = head.split('|').map((x) => x.trim()); const about = rest.shift().trim(); add(id, group, rest.join('\n').trim(), 'Prime', 'own', about); }
let at = 0; const chunks = []; const list = rows.map(({ text, ...r }) => { const b = Buffer.from(`${text}\n\n`, 'utf8'); chunks.push(b); const heads = [...text.matchAll(/^#{2,4} (.+)$/gm)].map((m) => m[1]).join(' ').slice(0, 400); const o = { ...r, heads, at, size: b.length }; at += b.length; return o; });
fs.writeFileSync('data/prime-methods.txt', Buffer.concat(chunks));
fs.writeFileSync('data/prime-methods.json', JSON.stringify({ source: { name: 'ECC', url: 'https://github.com/affaan-m/ecc', licence: 'MIT, Copyright (c) 2026 Affaan Mustafa. Parts marked Apache-2.0 keep that licence. Texts are shortened.', notice: fs.readFileSync(path.join(root, 'LICENSE'), 'utf8').trim() }, methods: list }, null, 0));
console.log(`${list.length} methods, ${Math.round(at / 1024)} KB of text`, Object.entries(list.reduce((n, r) => ({ ...n, [r.group]: (n[r.group] || 0) + 1 }), {})).map(([k, v]) => `${k} ${v}`).join(', '));
