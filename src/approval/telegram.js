import { Bot, InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { addExamples, getDraft, updateDraft } from '../db.js';

const LABEL = { threads_comment: 'Komentar Threads', threads_dm: 'DM Threads', whatsapp: 'WhatsApp' };
const senders = new Map(); // platform -> async (draft, text) => void
let bot = null;
let editingDraftId = null;

export function registerSender(platform, fn) {
  senders.set(platform, fn);
}

const esc = (s = '') => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const cut = (s = '', n = 700) => (s.length > n ? s.slice(0, n) + '…' : s);

function isOwner(ctx) {
  return config.telegram.ownerId && ctx.from?.id === config.telegram.ownerId;
}

async function sendAndRecord(draftId, text) {
  const draft = getDraft(draftId);
  if (!draft || draft.status !== 'pending') return 'Draf ini sudah diproses.';
  const send = senders.get(draft.platform);
  if (!send) return `Belum ada pengirim untuk ${draft.platform}.`;
  try {
    await send(draft, text);
    updateDraft(draftId, { status: 'sent', final_text: text, decided_at: new Date().toISOString() });
    // Balasan yang disetujui/diedit jadi contoh baru, supaya gaya makin pas.
    addExamples([
      { source: text === draft.draft ? draft.platform : 'edited', contact: draft.author, incoming: draft.incoming, reply: text },
    ]);
    return '✅ Terkirim.';
  } catch (e) {
    updateDraft(draftId, { status: 'failed', error: String(e.message || e) });
    return `❌ Gagal mengirim: ${esc(String(e.message || e))}`;
  }
}

export function startTelegram() {
  if (!config.telegram.token) {
    console.warn('[telegram] TELEGRAM_BOT_TOKEN kosong, persetujuan lewat Telegram dimatikan.');
    return null;
  }
  bot = new Bot(config.telegram.token);

  bot.command('start', (ctx) =>
    ctx.reply(
      `Chat id kamu: ${ctx.chat.id}\nIsi TELEGRAM_OWNER_ID=${ctx.from.id} di file .env lalu jalankan ulang server.`
    )
  );

  bot.callbackQuery(/^(send|edit|skip):(\d+)$/, async (ctx) => {
    if (!isOwner(ctx)) return ctx.answerCallbackQuery('Bukan pemilik bot');
    const [, action, idStr] = ctx.match;
    const id = Number(idStr);
    const draft = getDraft(id);
    if (!draft) return ctx.answerCallbackQuery('Draf tidak ditemukan');

    if (action === 'skip') {
      updateDraft(id, { status: 'skipped', decided_at: new Date().toISOString() });
      await ctx.answerCallbackQuery('Diabaikan');
      return ctx.editMessageReplyMarkup({ reply_markup: undefined }).then(() => ctx.reply('🙈 Diabaikan.'));
    }
    if (action === 'edit') {
      editingDraftId = id;
      await ctx.answerCallbackQuery();
      return ctx.reply('Ketik balasan versi kamu. Pesan berikutnya akan langsung dikirim.');
    }
    await ctx.answerCallbackQuery('Mengirim…');
    await ctx.editMessageReplyMarkup({ reply_markup: undefined });
    return ctx.reply(await sendAndRecord(id, draft.draft), { parse_mode: 'HTML' });
  });

  bot.on('message:text', async (ctx) => {
    if (!isOwner(ctx) || !editingDraftId) return;
    const id = editingDraftId;
    editingDraftId = null;
    return ctx.reply(await sendAndRecord(id, ctx.message.text), { parse_mode: 'HTML' });
  });

  bot.catch((err) => console.error('[telegram]', err.message));
  bot.start({ onStart: (me) => console.log(`[telegram] bot @${me.username} aktif`) });
  return bot;
}

/** Kirim draf ke Telegram Rilo dengan tombol Kirim / Edit / Abaikan. */
export async function notifyDraft(draftId, result) {
  if (!bot || !config.telegram.ownerId) {
    console.log(`[draf #${draftId}]`, result.reply);
    return;
  }
  const d = getDraft(draftId);
  const flags = [result.category, result.needs_rilo ? '⚠️ butuh info dari kamu' : null].filter(Boolean).join(' · ');
  const text =
    `<b>${LABEL[d.platform] || d.platform}</b> dari <b>${esc(d.author || '?')}</b>\n` +
    (d.context ? `<i>${esc(cut(d.context, 300))}</i>\n` : '') +
    `\n💬 ${esc(cut(d.incoming))}\n\n✍️ <b>Draf:</b>\n${esc(d.draft)}\n\n<code>${esc(flags)}</code>` +
    (result.note ? `\n📝 ${esc(result.note)}` : '');
  const kb = new InlineKeyboard().text('Kirim', `send:${draftId}`).text('Edit', `edit:${draftId}`).text('Abaikan', `skip:${draftId}`);
  await bot.api.sendMessage(config.telegram.ownerId, text, { parse_mode: 'HTML', reply_markup: kb });
}
