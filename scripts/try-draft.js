// Uji draf dari terminal tanpa platform apa pun.
// Pemakaian: npm run try -- "bang, jasa bikin aplikasi flutter berapaan?" [threads_comment|threads_dm|whatsapp]
import { draftReply } from '../src/drafter.js';

const [incoming, platform = 'whatsapp'] = process.argv.slice(2);
if (!incoming) {
  console.error('Tulis pesan masuk sebagai argumen.');
  process.exit(1);
}
const result = await draftReply({ platform, incoming, author: 'tes' });
console.log(JSON.stringify(result, null, 2));
