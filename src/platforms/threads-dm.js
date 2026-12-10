import crypto from 'node:crypto';
import { config } from '../config.js';
import { addExamples, createDraft, getDraft, updateDraft } from '../db.js';
import { draftReply } from '../drafter.js';

// Endpoint untuk ekstensi Chrome. DM Threads tidak punya API resmi,
// jadi bot hanya membuat draf; Rilo sendiri yang menekan Kirim di threads.com.

function authorized(req) {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!config.extensionToken || !token) return false;
  const a = Buffer.from(token), b = Buffer.from(config.extensionToken);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function threadsDmRoutes(app) {
  app.post('/ext/draft', async (req, reply) => {
    if (!authorized(req)) return reply.code(401).send({ error: 'token salah' });
    const { incoming, history, author } = req.body || {};
    if (!incoming || typeof incoming !== 'string') return reply.code(400).send({ error: 'incoming kosong' });
    const input = { platform: 'threads_dm', incoming: incoming.slice(0, 4000), context: history?.slice?.(0, 4000), author };
    const result = await draftReply(input);
    const id = createDraft({ ...input, draft: result.reply });
    return { id, ...result };
  });

  // Ekstensi melapor teks yang akhirnya dikirim Rilo, supaya jadi contoh baru.
  app.post('/ext/sent', async (req, reply) => {
    if (!authorized(req)) return reply.code(401).send({ error: 'token salah' });
    const { id, text } = req.body || {};
    const d = getDraft(Number(id));
    if (!d || d.platform !== 'threads_dm' || typeof text !== 'string' || !text.trim()) return reply.code(400).send({ error: 'data salah' });
    updateDraft(d.id, { status: 'sent', final_text: text, decided_at: new Date().toISOString() });
    addExamples([{ source: text === d.draft ? 'threads_dm' : 'edited', contact: d.author, incoming: d.incoming, reply: text }]);
    return { ok: true };
  });
}
