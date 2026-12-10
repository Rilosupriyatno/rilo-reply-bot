import crypto from 'node:crypto';
import { config } from '../config.js';
import { createDraft, draftExists } from '../db.js';
import { draftReply } from '../drafter.js';
import { registerSender } from '../approval/actions.js';
import { notifyDraft } from '../approval/notify.js';

const API = 'https://graph.threads.com/v1.0';
const PUBLISH_DELAY_MS = Number(process.env.THREADS_PUBLISH_DELAY_MS || 30000); // Meta menyarankan ~30 detik

async function threadsApi(method, path, params = {}) {
  const url = new URL(API + path);
  const body = new URLSearchParams({ ...params, access_token: config.threads.accessToken });
  const res =
    method === 'GET'
      ? await fetch(`${url}?${body}`)
      : await fetch(url, { method, body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const json = await res.json();
  if (!res.ok || json.error) throw new Error(json.error?.message || `Threads API ${res.status}`);
  return json;
}

export async function getPostText(id) {
  try {
    return (await threadsApi('GET', `/${id}`, { fields: 'text,username' })).text || '';
  } catch {
    return '';
  }
}

/** Kirim balasan: buat container, tunggu, lalu publish. */
export async function sendThreadsReply(replyToId, text) {
  const { id: creationId } = await threadsApi('POST', '/me/threads', { media_type: 'TEXT', text, reply_to_id: replyToId });
  await new Promise((r) => setTimeout(r, PUBLISH_DELAY_MS));
  return threadsApi('POST', `/${config.threads.userId}/threads_publish`, { creation_id: creationId });
}

export function verifySignature(rawBody, header) {
  if (!config.threads.appSecret) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', config.threads.appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(header || '');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Ambil event balasan dari payload webhook (field "replies"). */
export function extractReplies(payload) {
  const out = [];
  const entries = Array.isArray(payload?.entry) ? payload.entry : [payload];
  for (const entry of entries) {
    const values = Array.isArray(entry?.values) ? entry.values : entry?.values ? [entry.values] : entry?.changes || [];
    for (const v of values) {
      if (v?.field === 'replies' && v.value?.id && v.value?.text) out.push(v.value);
    }
  }
  return out;
}

export async function handleReplyEvent(reply) {
  if ((reply.username || '').toLowerCase() === config.threads.username) return; // balasan sendiri
  if (draftExists('threads_comment', reply.id)) return; // webhook bisa terkirim dua kali

  const rootId = reply.root_post?.id;
  const parentId = reply.replied_to?.id;
  const parts = [];
  if (rootId) parts.push(`Post Rilo: ${await getPostText(rootId)}`);
  if (parentId && parentId !== rootId) parts.push(`Dibalas ke: ${await getPostText(parentId)}`);
  const context = parts.join('\n');

  const input = { platform: 'threads_comment', incoming: reply.text, context, author: reply.username };
  const result = await draftReply(input);
  if (result.category === 'spam') return;

  const id = createDraft({ ...input, targetId: reply.id, draft: result.reply });
  if (id) await notifyDraft(id, result);
}

export function threadsRoutes(app) {
  registerSender('threads_comment', (draft, text) => sendThreadsReply(draft.target_id, text));

  // Verifikasi webhook dari dashboard Meta
  app.get('/webhooks/threads', async (req, reply) => {
    const q = req.query;
    if (q['hub.mode'] === 'subscribe' && q['hub.verify_token'] === config.threads.verifyToken) {
      return reply.type('text/plain').send(q['hub.challenge']);
    }
    return reply.code(403).send('forbidden');
  });

  app.post('/webhooks/threads', async (req, reply) => {
    if (!verifySignature(req.rawBody, req.headers['x-hub-signature-256'])) {
      return reply.code(401).send('bad signature');
    }
    const events = extractReplies(req.body);
    reply.code(200).send('ok'); // balas cepat ke Meta, proses di belakang
    for (const ev of events) {
      handleReplyEvent(ev).catch((e) => console.error('[threads]', e.message));
    }
  });
}
