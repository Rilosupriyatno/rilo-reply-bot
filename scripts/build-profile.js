// Membuat data/style-profile.md dari contoh yang sudah diimpor. Baca dan koreksi hasilnya!
import { allExamples } from '../src/db.js';
import { buildStyleProfile } from '../src/style/profile.js';
import { config } from '../src/config.js';

const examples = allExamples();
if (examples.length < 30) {
  console.error(`Baru ada ${examples.length} contoh. Impor lebih banyak chat dulu (minimal ~30, idealnya ratusan).`);
  process.exit(1);
}
const profile = await buildStyleProfile(examples);
console.log(profile);
console.log(`\nDisimpan di ${config.profilePath}. Edit file itu kalau ada yang kurang pas.`);
