import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseWhatsAppExport, toReplyPairs, redact } from '../src/importers/whatsapp.js';
import { ExampleIndex } from '../src/style/retrieve.js';
import { extractReplies, verifySignature } from '../src/platforms/threads.js';
import { buildPrompt } from '../src/drafter.js';
import crypto from 'node:crypto';

const ANDROID = `12/03/24 21.15 - Budi: bang
12/03/24 21.15 - Budi: jadi bikin aplikasinya?
12/03/24 21.20 - Rilo: jadi dong wkwk
besok gw kabarin
12/03/24 21.21 - Budi: <Media tidak disertakan>
12/03/24 21.22 - Budi: nomor gw 081234567890 ya
12/03/24 21.25 - Rilo: siap`;

const IOS = `[12/03/24 21.15.03] Sari: halo ril, udah liat email aku?
[12/03/24 21.16.10] Rilo: udah kok, nanti sore aku bales ya 🙏`;

test('parse ekspor Android, gabung pesan beruntun, skip media', () => {
  const msgs = parseWhatsAppExport(ANDROID);
  assert.equal(msgs.length, 5);
  assert.equal(msgs[2].text, 'jadi dong wkwk\nbesok gw kabarin');
  const pairs = toReplyPairs(msgs, 'Rilo');
  assert.equal(pairs.length, 2);
  assert.equal(pairs[0].incoming, 'bang\njadi bikin aplikasinya?');
  assert.equal(pairs[1].incoming, 'nomor gw [nomor] ya');
  assert.equal(pairs[1].reply, 'siap');
});

test('parse ekspor iOS', () => {
  const pairs = toReplyPairs(parseWhatsAppExport(IOS), 'rilo');
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].contact, 'Sari');
});

test('redact email, nomor, link', () => {
  assert.equal(redact('a@b.com +6281234567890 https://x.y/z'), '[email] [nomor] [link]');
});

test('retrieval menemukan contoh yang mirip', () => {
  const idx = new ExampleIndex([
    { id: 1, source: 'whatsapp', incoming: 'harga jasa aplikasi flutter berapa', reply: 'tergantung fiturnya bang' },
    { id: 2, source: 'whatsapp', incoming: 'udah makan belum', reply: 'udah wkwk' },
    { id: 3, source: 'whatsapp', incoming: 'mantap kontennya', reply: 'makasih banyak 🙏' },
  ]);
  assert.equal(idx.search('bikin aplikasi flutter harganya berapaan?')[0].id, 1);
  const { system, user } = buildPrompt({ platform: 'threads_comment', incoming: 'flutter berapa?', author: 'x' }, idx);
  assert.match(system, /profil_gaya/);
  assert.match(user, /tergantung fiturnya bang/);
});

test('ambil event replies dari webhook Threads', () => {
  const payload = {
    app_id: '1', topic: 'moderate', target_id: '2', time: 1,
    values: { field: 'replies', value: { id: '9', username: 'budi', text: 'keren bang', replied_to: { id: '5' }, root_post: { id: '5', owner_id: '2', username: 'rilo' } } },
  };
  const ev = extractReplies(payload);
  assert.equal(ev.length, 1);
  assert.equal(ev[0].id, '9');
  assert.equal(extractReplies({ entry: [payload] }).length, 1);
});

test('cek tanda tangan webhook', async () => {
  const { config } = await import('../src/config.js');
  config.threads.appSecret = 'rahasia';
  const body = Buffer.from('{"a":1}');
  const sig = 'sha256=' + crypto.createHmac('sha256', 'rahasia').update(body).digest('hex');
  assert.equal(verifySignature(body, sig), true);
  assert.equal(verifySignature(body, 'sha256=salah'), false);
});
