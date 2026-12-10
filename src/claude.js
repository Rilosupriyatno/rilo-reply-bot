import Anthropic from '@anthropic-ai/sdk';
import { config } from './config.js';

// Kredensial dibaca otomatis: ANTHROPIC_API_KEY, atau profil dari `ant auth login`.
export const client = new Anthropic();

/**
 * Panggil Claude dan kembalikan teks jawabannya.
 * Fallback server-side aktif: kalau model utama menolak (refusal), API mencoba model cadangan.
 */
export async function ask({ system, messages, maxTokens = 4000, effort = 'low', format }) {
  const response = await client.beta.messages.create({
    model: config.model,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system,
    messages,
    output_config: { effort, ...(format ? { format } : {}) },
  });
  if (response.stop_reason === 'refusal') {
    throw new Error('Claude menolak membuat balasan untuk pesan ini');
  }
  return response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
}
