import { config } from '../config.js';
import { getDraft } from '../db.js';
import { notifyTelegram } from './telegram.js';

/**
 * Beri tahu Rilo ada draf baru.
 * Mode n8n (N8N_DRAFT_WEBHOOK_URL terisi): kirim JSON ke workflow n8n.
 * Mode Node: kirim langsung ke Telegram.
 */
export async function notifyDraft(draftId, result) {
  if (!config.n8n.draftWebhookUrl) return notifyTelegram(draftId, result);
  const d = getDraft(draftId);
  const res = await fetch(config.n8n.draftWebhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(config.n8n.webhookSecret ? { 'X-Bot-Secret': config.n8n.webhookSecret } : {}),
    },
    body: JSON.stringify({
      draft_id: d.id,
      platform: d.platform,
      author: d.author,
      incoming: d.incoming,
      context: d.context,
      draft: d.draft,
      category: result.category,
      needs_rilo: result.needs_rilo,
      note: result.note,
    }),
  });
  if (!res.ok) throw new Error(`n8n webhook ${res.status}`);
}
