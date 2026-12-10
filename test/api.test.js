import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

process.env.API_TOKEN = 'tok';
process.env.DB_PATH = path.join(os.tmpdir(), `rilo-api-test-${process.pid}.db`);

const { buildApp } = await import('../src/server.js');
const { createDraft, getDraft, allExamples } = await import('../src/db.js');
const { registerSender } = await import('../src/approval/actions.js');

const sent = [];
registerSender('whatsapp', async (draft, text) => sent.push({ id: draft.id, text }));
const app = buildApp();
const auth = { authorization: 'Bearer tok' };

test('API menolak tanpa token', async () => {
  const r = await app.inject({ method: 'POST', url: '/api/drafts/1/send' });
  assert.equal(r.statusCode, 401);
});

test('kirim versi editan, lalu jadi contoh baru', async () => {
  const id = createDraft({ platform: 'whatsapp', incoming: 'jadi besok?', author: 'Budi', draft: 'jadi dong' });
  const r = await app.inject({ method: 'POST', url: `/api/drafts/${id}/send`, headers: auth, payload: { text: 'jadi bang wkwk' } });
  assert.equal(r.statusCode, 200);
  assert.equal(r.json().edited, true);
  assert.deepEqual(sent.at(-1), { id, text: 'jadi bang wkwk' });
  assert.equal(getDraft(id).status, 'sent');
  assert.ok(allExamples().some((e) => e.source === 'edited' && e.reply === 'jadi bang wkwk'));
  const again = await app.inject({ method: 'POST', url: `/api/drafts/${id}/send`, headers: auth });
  assert.equal(again.statusCode, 409);
});

test('abaikan draf', async () => {
  const id = createDraft({ platform: 'whatsapp', incoming: 'promo!!', draft: '-' });
  const r = await app.inject({ method: 'POST', url: `/api/drafts/${id}/skip`, headers: auth });
  assert.equal(r.statusCode, 200);
  assert.equal(getDraft(id).status, 'skipped');
});

test('platform tanpa pengirim ditolak dengan jelas', async () => {
  const id = createDraft({ platform: 'threads_dm', incoming: 'halo', draft: 'halo juga' });
  const r = await app.inject({ method: 'POST', url: `/api/drafts/${id}/send`, headers: auth });
  assert.equal(r.statusCode, 400);
  assert.match(r.json().error, /pengirim/);
});

test('validasi /api/draft', async () => {
  const r = await app.inject({ method: 'POST', url: '/api/draft', headers: auth, payload: { platform: 'x', incoming: 'a' } });
  assert.equal(r.statusCode, 400);
});
