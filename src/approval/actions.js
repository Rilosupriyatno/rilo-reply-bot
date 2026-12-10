import { addExamples, getDraft, updateDraft } from '../db.js';

// Aksi atas draf yang dipakai bersama oleh Telegram (mode Node) dan API (mode n8n).

const senders = new Map(); // platform -> async (draft, text) => void

export function registerSender(platform, fn) {
  senders.set(platform, fn);
}

/** Kirim draf (atau versi editan) ke platform, lalu simpan sebagai contoh baru. */
export async function sendDraft(draftId, text) {
  const draft = getDraft(draftId);
  if (!draft) return { ok: false, status: 404, error: 'Draf tidak ditemukan' };
  if (draft.status !== 'pending') return { ok: false, status: 409, error: `Draf sudah berstatus ${draft.status}` };
  const finalText = (text ?? draft.draft).trim();
  if (!finalText) return { ok: false, status: 400, error: 'Teks balasan kosong' };
  const send = senders.get(draft.platform);
  if (!send) return { ok: false, status: 400, error: `Belum ada pengirim untuk ${draft.platform}` };

  updateDraft(draftId, { status: 'sending' }); // cegah klik ganda selama menunggu publish
  try {
    await send(draft, finalText);
  } catch (e) {
    updateDraft(draftId, { status: 'failed', error: String(e.message || e) });
    return { ok: false, status: 502, error: `Gagal mengirim: ${e.message || e}` };
  }
  updateDraft(draftId, { status: 'sent', final_text: finalText, decided_at: new Date().toISOString() });
  recordExample(draft, finalText);
  return { ok: true, edited: finalText !== draft.draft };
}

/** Catat balasan final yang dikirim di luar bot (mis. lewat ekstensi), lalu simpan sebagai contoh. */
export function markSent(draftId, text) {
  const draft = getDraft(draftId);
  if (!draft) return { ok: false, status: 404, error: 'Draf tidak ditemukan' };
  if (typeof text !== 'string' || !text.trim()) return { ok: false, status: 400, error: 'Teks kosong' };
  updateDraft(draftId, { status: 'sent', final_text: text, decided_at: new Date().toISOString() });
  recordExample(draft, text);
  return { ok: true };
}

export function skipDraft(draftId) {
  const draft = getDraft(draftId);
  if (!draft) return { ok: false, status: 404, error: 'Draf tidak ditemukan' };
  if (draft.status !== 'pending') return { ok: false, status: 409, error: `Draf sudah berstatus ${draft.status}` };
  updateDraft(draftId, { status: 'skipped', decided_at: new Date().toISOString() });
  return { ok: true };
}

function recordExample(draft, text) {
  addExamples([
    { source: text === draft.draft ? draft.platform : 'edited', contact: draft.author, incoming: draft.incoming, reply: text },
  ]);
}
