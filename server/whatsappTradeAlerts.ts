import crypto from 'node:crypto';
import sharp from 'sharp';
import { getAllCustomers, isActiveCommunityMember, syncUsersFromDurable, type StoredUser } from './authService.js';
import { durableEnabled, redisCmd } from './durableStore.js';

export interface AlertCandle { time: number; open: number; high: number; low: number; close: number }
export interface WhatsAppTradeEvent {
  id: string;
  kind: 'ACTIVATED' | 'DEACTIVATED';
  symbol: string;
  display: string;
  side: 1 | -1;
  level?: 1 | 2;
  time: number;
  text: string;
  price?: number;
  stop?: number;
  target?: number;
  zoneTop?: number;
  zoneBottom?: number;
  models?: string[];
  score?: number;
}

const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_API_VERSION || 'v27.0';
const SENT_PREFIX = 'ppfx:whatsapp:trade-alert:sent:';
const LOCK_PREFIX = 'ppfx:whatsapp:trade-alert:lock:';
const MAX_ALERT_AGE_MS = 15 * 60_000;

export function normalizeWhatsAppNumber(value: unknown): string | null {
  const number = String(value || '').trim();
  return /^\+[1-9]\d{7,14}$/.test(number) ? number.slice(1) : null;
}

export function isWhatsAppTradeAlertRecipient(user: StoredUser): boolean {
  return user.role === 'CUSTOMER' &&
    !user.isDeveloper &&
    user.whatsappTradeAlertsOptIn === true &&
    Boolean(normalizeWhatsAppNumber(user.whatsapp)) &&
    isActiveCommunityMember(user);
}

export function whatsappTradeAlertConfig() {
  const configured = Boolean(
    process.env.WHATSAPP_CLOUD_ACCESS_TOKEN &&
    process.env.WHATSAPP_PHONE_NUMBER_ID &&
    process.env.WHATSAPP_READY_TEMPLATE &&
    process.env.WHATSAPP_DEACTIVATED_TEMPLATE &&
    process.env.WHATSAPP_TEMPLATE_LANGUAGE &&
    /^v\d+\.\d+$/.test(GRAPH_VERSION) &&
    durableEnabled
  );
  return { configured, durableDeliveryStore: durableEnabled };
}

const escapeXml = (value: string) => value.replace(/[<>&'"]/g, (char) => ({
  '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;',
}[char]!));

export function buildTradeChartSvg(event: WhatsAppTradeEvent, candleInput: AlertCandle[]): string | null {
  const candles = candleInput.filter((c) =>
    [c.time, c.open, c.high, c.low, c.close].every(Number.isFinite) &&
    c.high >= Math.max(c.open, c.close) &&
    c.low <= Math.min(c.open, c.close)
  ).slice(-64);
  if (candles.length < 5 || ![event.price, event.stop, event.target, event.zoneTop, event.zoneBottom].every(Number.isFinite)) return null;

  const width = 1200, height = 675;
  const plot = { left: 92, right: 1110, top: 118, bottom: 560 };
  const levels = [event.stop!, event.target!, event.zoneTop!, event.zoneBottom!, ...candles.flatMap((c) => [c.low, c.high])];
  let min = Math.min(...levels), max = Math.max(...levels);
  const pad = (max - min) * 0.08 || Math.abs(max) * 0.001 || 0.0001;
  min -= pad; max += pad;
  const y = (price: number) => plot.bottom - ((price - min) / (max - min)) * (plot.bottom - plot.top);
  const step = (plot.right - plot.left) / candles.length;
  const bodyWidth = Math.max(3, Math.min(12, step * 0.58));
  const candleSvg = candles.map((c, i) => {
    const x = plot.left + step * (i + 0.5);
    const color = c.close >= c.open ? '#34d399' : '#fb7185';
    const top = y(Math.max(c.open, c.close));
    const bodyHeight = Math.max(2, Math.abs(y(c.open) - y(c.close)));
    return `<line x1="${x.toFixed(1)}" y1="${y(c.high).toFixed(1)}" x2="${x.toFixed(1)}" y2="${y(c.low).toFixed(1)}" stroke="${color}" stroke-width="2"/><rect x="${(x - bodyWidth / 2).toFixed(1)}" y="${top.toFixed(1)}" width="${bodyWidth.toFixed(1)}" height="${bodyHeight.toFixed(1)}" rx="1" fill="${color}"/>`;
  }).join('');
  const grid = Array.from({ length: 6 }, (_, i) => {
    const gy = plot.top + ((plot.bottom - plot.top) * i) / 5;
    const value = max - ((max - min) * i) / 5;
    return `<line x1="${plot.left}" y1="${gy}" x2="${plot.right}" y2="${gy}" stroke="#263244" stroke-width="1"/><text x="1098" y="${gy - 6}" fill="#9ca3af" font-size="15" text-anchor="end">${value.toPrecision(7)}</text>`;
  }).join('');
  const zoneTop = y(event.zoneTop!), zoneBottom = y(event.zoneBottom!);
  const zoneY = Math.min(zoneTop, zoneBottom), zoneHeight = Math.max(2, Math.abs(zoneBottom - zoneTop));
  const line = (price: number, label: string, color: string, dash = '') =>
    `<line x1="${plot.left}" y1="${y(price)}" x2="${plot.right}" y2="${y(price)}" stroke="${color}" stroke-width="2" ${dash ? `stroke-dasharray="${dash}"` : ''}/><text x="${plot.left + 8}" y="${y(price) - 7}" fill="${color}" font-size="15" font-weight="700">${label} ${price.toPrecision(7)}</text>`;
  const direction = event.side > 0 ? 'BUY' : 'SELL';
  const title = `${event.display}  |  ${direction}  |  Level ${event.level || 1}  |  H1`;
  const candlesStart = new Date(candles[0].time).toISOString().slice(0, 10);
  const candlesEnd = new Date(candles[candles.length - 1].time).toISOString().slice(0, 10);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" fill="#080d18"/>
    <text x="48" y="46" fill="#f8fafc" font-size="25" font-weight="800" font-family="Arial,sans-serif">PRIME PIP BY WAHAB</text>
    <text x="48" y="83" fill="#cbd5e1" font-size="22" font-weight="700" font-family="Arial,sans-serif">${escapeXml(title)}</text>
    <text x="1110" y="47" fill="#fbbf24" font-size="16" text-anchor="end" font-family="Arial,sans-serif">H1 PRICE SNAPSHOT · ${escapeXml(candlesStart)} — ${escapeXml(candlesEnd)}</text>
    <rect x="${plot.left}" y="${zoneY}" width="${plot.right - plot.left}" height="${zoneHeight}" fill="#fbbf24" opacity=".12"/>
    ${grid}${candleSvg}
    ${line(event.price!, 'ENTRY / H1 CLOSE', '#38bdf8')}
    ${line(event.stop!, 'STOP', '#fb7185', '7 5')}
    ${line(event.target!, 'TARGET', '#34d399', '7 5')}
    <text x="48" y="610" fill="#e2e8f0" font-size="16" font-family="Arial,sans-serif">Zone ${event.zoneBottom!.toPrecision(7)} – ${event.zoneTop!.toPrecision(7)} · Model ${escapeXml((event.models || []).join(' + ') || 'SBT')}</text>
    <text x="48" y="642" fill="#94a3b8" font-size="14" font-family="Arial,sans-serif">Market-data H1 chart snapshot, not an official TradingView screenshot. Verify current prices before acting.</text>
  </svg>`;
}

async function graphRequest(path: string, init: RequestInit) {
  const token = process.env.WHATSAPP_CLOUD_ACCESS_TOKEN!;
  const response = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`WhatsApp Graph API returned HTTP ${response.status}${body?.error?.code ? ` (code ${body.error.code})` : ''}.`);
  return body;
}

async function uploadChart(event: WhatsAppTradeEvent, candles: AlertCandle[]): Promise<string> {
  const png = await renderTradeAlertPng(event, candles);
  if (!png) throw new Error('Chart data is incomplete; the alert image was not generated.');
  const form = new FormData();
  form.append('messaging_product', 'whatsapp');
  form.append('type', 'image/png');
  form.append('file', new Blob([png], { type: 'image/png' }), `${event.symbol}-H1-setup.png`);
  const result = await graphRequest(`${process.env.WHATSAPP_PHONE_NUMBER_ID}/media`, { method: 'POST', body: form });
  if (!result?.id) throw new Error('WhatsApp media upload returned no media ID.');
  return String(result.id);
}

export async function renderTradeAlertPng(event: WhatsAppTradeEvent, candles: AlertCandle[]): Promise<Buffer | null> {
  const svg = buildTradeChartSvg(event, candles);
  if (!svg) return null;
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

function alertBody(event: WhatsAppTradeEvent): string {
  const setupTime = new Date(event.time).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  if (event.kind === 'DEACTIVATED') {
    return `Prime Pip by Wahab — ${event.display} Level ${event.level || ''} ${event.side > 0 ? 'BUY' : 'SELL'} zone DEACTIVATED at ${setupTime}. Do not use the previous setup. ${event.text} Educational information only; not financial advice. Manage alerts in the app.`;
  }
  const model = event.models?.length ? event.models.join(' + ') : 'Prime Pip SBT';
  const score = Number.isFinite(event.score) ? `${event.score! > 0 ? '+' : ''}${Math.round(event.score!)}` : 'n/a';
  const chartLink = `https://www.tradingview.com/chart/?symbol=${encodeURIComponent(event.symbol)}`;
  return `Prime Pip by Wahab — CONFIRMED H1 SETUP\n${event.display} ${event.side > 0 ? 'BUY' : 'SELL'} · Level ${event.level || 1}\nModel: ${model}\nH1 close / entry reference: ${event.price}\nZone: ${event.zoneBottom}–${event.zoneTop}\nStop: ${event.stop} · Target: ${event.target}\nFundamental score: ${score}\nConfirmed: ${setupTime}\nOpen chart: ${chartLink}\nEducational information only, not financial advice. Verify live prices; this setup can change. Manage alerts in the app.`;
}

async function sendTemplate(to: string, event: WhatsAppTradeEvent, imageId?: string) {
  const isReady = event.kind === 'ACTIVATED';
  const templateName = isReady ? process.env.WHATSAPP_READY_TEMPLATE! : process.env.WHATSAPP_DEACTIVATED_TEMPLATE!;
  const components: any[] = [];
  if (imageId) components.push({ type: 'header', parameters: [{ type: 'image', image: { id: imageId } }] });
  components.push({ type: 'body', parameters: [{ type: 'text', text: alertBody(event) }] });
  const result = await graphRequest(`${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: { name: templateName, language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE! }, components },
    }),
  });
  if (!Array.isArray(result?.messages) || !result.messages[0]?.id) throw new Error('WhatsApp accepted no message for this alert.');
}

const eventKey = (eventId: string, userId: string) =>
  crypto.createHash('sha256').update(`${eventId}:${userId}`).digest('hex');

async function sendToRecipient(user: StoredUser, event: WhatsAppTradeEvent, imageId?: string): Promise<boolean> {
  const to = normalizeWhatsAppNumber(user.whatsapp);
  if (!to) return false;
  const key = eventKey(event.id, user.id);
  const sentKey = `${SENT_PREFIX}${key}`;
  const lockKey = `${LOCK_PREFIX}${key}`;
  const lockToken = crypto.randomUUID();
  const lock = await redisCmd(['SET', lockKey, lockToken, 'NX', 'EX', 120]);
  if (lock !== 'OK') return false;
  try {
    if (await redisCmd(['GET', sentKey])) return false;
    await sendTemplate(to, event, imageId);
    await redisCmd(['SET', sentKey, '1', 'EX', 30 * 86400]);
    return true;
  } finally {
    if (await redisCmd(['GET', lockKey]).catch(() => null) === lockToken) {
      await redisCmd(['DEL', lockKey]).catch(() => null);
    }
  }
}

export async function deliverWhatsAppTradeEvent(event: WhatsAppTradeEvent, candles: AlertCandle[] = []) {
  const config = whatsappTradeAlertConfig();
  if (!config.configured) return { status: 'not_configured' as const, sent: 0, eligible: 0 };
  if (!event.id || !['ACTIVATED', 'DEACTIVATED'].includes(event.kind)) return { status: 'ignored' as const, sent: 0, eligible: 0 };
  if (!Number.isFinite(event.time) || Date.now() - event.time < 0 || Date.now() - event.time > MAX_ALERT_AGE_MS) {
    return { status: 'stale' as const, sent: 0, eligible: 0 };
  }
  await syncUsersFromDurable(0);
  const recipients = getAllCustomers().filter(isWhatsAppTradeAlertRecipient);
  if (!recipients.length) return { status: 'no_opted_in_recipients' as const, sent: 0, eligible: 0 };
  const imageId = event.kind === 'ACTIVATED' ? await uploadChart(event, candles) : undefined;
  let sent = 0, failed = 0, cursor = 0;
  const worker = async () => {
    while (cursor < recipients.length) {
      const user = recipients[cursor++];
      try { if (await sendToRecipient(user, event, imageId)) sent++; }
      catch (error) {
        failed++;
        console.error(`[WhatsApp alerts] Delivery failed for recipient ${crypto.createHash('sha256').update(user.id).digest('hex').slice(0, 12)}:`, error instanceof Error ? error.message : 'unknown error');
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(5, recipients.length) }, worker));
  return { status: failed ? 'partial' as const : 'complete' as const, sent, failed, eligible: recipients.length };
}
