import crypto from 'node:crypto';
import { config } from './config.js';
import { createDraft, getDraft } from './db.js';
import { draftReply } from './drafter.js';
import { sendDraft, skipDraft } from './approval/actions.js';

// API "otak gaya" untuk n8n. Semua endpoint butuh header Authorization: Bearer <API_TOKEN>.

const PLATFORMS = new Set(['threads_comment', 'threads_dm', 'whatsapp']);

export function bearerOk(req, expected) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!expected || !token) return false;
  const a = Buffer.from(token), b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const reply = (res, r) => (r.ok ? r : res.code(r.status).send({ error: r.error }));

export function apiRoutes(app) {
  app.addHook('onRequest', async (req, res) => {
    if (req.url.startsWith('/api/') && !bearerOk(req, config.apiToken)) {
      return res.code(401).send({ error: 'token salah' });
    }
  });

  // Buat draf untuk pesan apa pun (dipakai bila n8n yang menerima pesan masuk).
  app.post('/api/draft', async (req, res) => {
    const { platform, incoming, context, author, target_id, save = true } = req.body || {};
    if (!PLATFORMS.has(platform)) return res.code(400).send({ error: 'platform tidak dikenal' });
    if (!incoming || typeof incoming !== 'string') return res.code(400).send({ error: 'incoming kosong' });
    const input = { platform, incoming: incoming.slice(0, 4000), context: context?.slice?.(0, 4000), author };
    const result = await draftReply(input);
    const id = save ? createDraft({ ...input, targetId: target_id, draft: result.reply }) : null;
    return { id, ...result };
  });

  app.get('/api/drafts/:id', async (req, res) => {
    const d = getDraft(Number(req.params.id));
    return d || res.code(404).send({ error: 'Draf tidak ditemukan' });
  });

  // Kirim draf. Body opsional {text} untuk versi editan.
  app.post('/api/drafts/:id/send', async (req, res) => reply(res, await sendDraft(Number(req.params.id), req.body?.text)));

  app.post('/api/drafts/:id/skip', async (req, res) => reply(res, skipDraft(Number(req.params.id))));
}
