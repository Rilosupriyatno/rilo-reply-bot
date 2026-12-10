// Pemakaian: npm run import:wa -- "data/raw/Chat WhatsApp dengan Budi.txt" [file lain...]
import fs from 'node:fs';
import path from 'node:path';
import { config } from '../src/config.js';
import { addExamples } from '../src/db.js';
import { parseWhatsAppExport, toReplyPairs } from '../src/importers/whatsapp.js';

const files = process.argv.slice(2);
if (!files.length) {
  console.error('Sebutkan file ekspor .txt. Contoh: npm run import:wa -- data/raw/*.txt');
  process.exit(1);
}
let total = 0;
for (const f of files) {
  const messages = parseWhatsAppExport(fs.readFileSync(f, 'utf8'));
  const senders = new Set(messages.map((m) => m.sender));
  if (![...senders].some((s) => s.toLowerCase() === config.myWaName.toLowerCase())) {
    console.warn(`! ${path.basename(f)}: nama "${config.myWaName}" tidak ditemukan. Pengirim: ${[...senders].slice(0, 5).join(', ')}. Cek MY_WA_NAME di .env`);
    continue;
  }
  const pairs = toReplyPairs(messages, config.myWaName);
  total += addExamples(pairs);
  console.log(`✓ ${path.basename(f)}: ${messages.length} pesan, ${pairs.length} pasangan balasan`);
}
console.log(`Selesai, ${total} contoh ditambahkan.`);
