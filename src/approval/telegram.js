import { Bot, InlineKeyboard } from 'grammy';
import { config } from '../config.js';
import { getDraft } from '../db.js';
import { sendDraft, skipDraft } from './actions.js';

// Persetujuan lewat Telegram langsung dari Node. Dipakai bila N8N_DRAFT_WEBHOOK_URL kosong.

const LABEL = { threads_comment: 'Komentar Threads', threads_dm: 'Pesan Threads', whatsapp: 'WhatsApp' };
let bot = null;
let editingDraftId = null;

export const esc = (s = '') => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const cut = (s = '', n = 700) => (s.length > n ? s.slice(0, n) + '…' : s);

function isOwner(ctx) {
  return config.telegram.ownerId && ctx.from?.id === config.telegram.ownerId;
}

const resultText = (r) => (r.ok ? '✅ Terkirim.' : `❌ ${esc(r.error)}`);

export function startTelegram() {
  if (!config.telegram.token) {
    console.warn('[telegram] TELEGRAM_BOT_TOKEN kosong, persetujuan lewat Telegram di Node dimatikan.');
    return null;
  }
  bot = new Bot(config.telegram.token);

  bot.command('start', (ctx) =>
    ctx.reply(`Chat id kamu: ${ctx.from.id}\nIsi TELEGRAM_OWNER_ID=${ctx.from.id} di file .env lalu jalankan ulang server.`)
  );

  bot.callbackQuery(/^(send|edit|skip):(\d+)$/, async (ctx) => {
    if (!isOwner(ctx)) return ctx.answerCallbackQuery('Bukan pemilik bot');
    const [, action, idStr] = ctx.match;
    const id = Number(idStr);

    if (action === 'skip') {
      const r = skipDraft(id);
      await ctx.answerCallbackQuery(r.ok ? 'Diabaikan' : r.error);
      if (r.ok) await ctx.editMessageReplyMarkup({ reply_markup: undefined });
      return;
    }
    if (action === 'edit') {
      editingDraftId = id;
      await ctx.answerCallbackQuery();
      return ctx.reply('Ketik balasan versi kamu. Pesan berikutnya akan langsung dikirim.');
    }
    await ctx.answerCallbackQuery('Mengirim…');
    await ctx.editMessageReplyMarkup({ reply_markup: undefined });
    return ctx.reply(resultText(await sendDraft(id)), { parse_mode: 'HTML' });
  });

  bot.on('message:text', async (ctx) => {
    if (!isOwner(ctx) || !editingDraftId) return;
    const id = editingDraftId;
    editingDraftId = null;
    return ctx.reply(resultText(await sendDraft(id, ctx.message.text)), { parse_mode: 'HTML' });
  });

  bot.catch((err) => console.error('[telegram]', err.message));
  bot.start({ onStart: (me) => console.log(`[telegram] bot @${me.username} aktif`) });
  return bot;
}

/** Kirim draf ke Telegram Rilo dengan tombol Kirim / Edit / Abaikan. */
export async function notifyTelegram(draftId, result) {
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
