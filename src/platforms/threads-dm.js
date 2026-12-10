import { config } from '../config.js';
import { createDraft } from '../db.js';
import { markSent } from '../approval/actions.js';
import { bearerOk } from '../api.js';
import { draftReply } from '../drafter.js';

// Endpoint untuk ekstensi Chrome. DM Threads tidak punya API resmi,
// jadi bot hanya membuat draf; Rilo sendiri yang menekan Kirim di threads.com.

const authorized = (req) => bearerOk(req, config.extensionToken);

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
    const r = markSent(Number(id), text);
    return r.ok ? r : reply.code(r.status).send({ error: r.error });
  });
}
