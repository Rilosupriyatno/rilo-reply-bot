import 'dotenv/config';

const env = process.env;

export const config = {
  model: env.CLAUDE_MODEL || 'claude-opus-5-5',
  myWaName: env.MY_WA_NAME || 'Rilo',
  port: Number(env.PORT || 3000),
  publicUrl: env.PUBLIC_URL || '',
  dbPath: env.DB_PATH || new URL('../data/bot.db', import.meta.url).pathname,
  profilePath: new URL('../data/style-profile.md', import.meta.url).pathname,
  telegram: {
    token: env.TELEGRAM_BOT_TOKEN || '',
    ownerId: env.TELEGRAM_OWNER_ID ? Number(env.TELEGRAM_OWNER_ID) : null,
  },
  threads: {
    appSecret: env.THREADS_APP_SECRET || '',
    accessToken: env.THREADS_ACCESS_TOKEN || '',
    userId: env.THREADS_USER_ID || '',
    username: (env.THREADS_USERNAME || '').toLowerCase(),
    verifyToken: env.THREADS_WEBHOOK_VERIFY_TOKEN || '',
  },
  extensionToken: env.EXTENSION_TOKEN || '',
  apiToken: env.API_TOKEN || '',
  n8n: {
    draftWebhookUrl: env.N8N_DRAFT_WEBHOOK_URL || '',
    webhookSecret: env.N8N_WEBHOOK_SECRET || '',
  },
};
