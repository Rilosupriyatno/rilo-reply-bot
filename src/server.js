import Fastify from 'fastify';
import { config } from './config.js';
import { getDb } from './db.js';
import { startTelegram } from './approval/telegram.js';
import { threadsRoutes } from './platforms/threads.js';
import { threadsDmRoutes } from './platforms/threads-dm.js';
import { apiRoutes } from './api.js';

export function buildApp() {
  const app = Fastify({ logger: { level: 'info' }, bodyLimit: 1024 * 1024 });

  // Simpan body mentah untuk cek tanda tangan webhook Meta
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (req, body, done) => {
    req.rawBody = body;
    try {
      done(null, body.length ? JSON.parse(body.toString('utf8')) : {});
    } catch (e) {
      e.statusCode = 400;
      done(e);
    }
  });

  app.get('/health', async () => ({ ok: true }));
  apiRoutes(app);
  threadsRoutes(app);
  threadsDmRoutes(app);
  return app;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  getDb();
  // Di mode n8n, bot Telegram dipegang n8n, jadi Node tidak ikut polling.
  if (!config.n8n.draftWebhookUrl) startTelegram();
  const app = buildApp();
  await app.listen({ port: config.port, host: '0.0.0.0' });
}
