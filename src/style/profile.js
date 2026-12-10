import fs from 'node:fs';
import { ask } from '../claude.js';
import { config } from '../config.js';

/** Buat ringkasan gaya membalas dari sampel contoh. Hasilnya disimpan di data/style-profile.md untuk dikoreksi Rilo. */
export async function buildStyleProfile(examples, { sampleSize = 250 } = {}) {
  const sample = [...examples].sort(() => Math.random() - 0.5).slice(0, sampleSize);
  const text = sample
    .map((e, i) => `#${i + 1} [${e.source}]\nMASUK: ${e.incoming}\nBALASAN RILO: ${e.reply}`)
    .join('\n\n');

  const profile = await ask({
    effort: 'medium',
    maxTokens: 8000,
    system:
      'Kamu menganalisis gaya menulis seseorang dari contoh chat nyata. Tulis dalam bahasa Indonesia, ringkas, dan spesifik. Jangan menyalin data pribadi.',
    messages: [
      {
        role: 'user',
        content: `Berikut contoh pesan masuk dan balasan Rilo.\n\n${text}\n\nTulis profil gaya balasan Rilo dalam markdown dengan bagian:\n1. Panjang balasan yang biasa (kata/kalimat)\n2. Sapaan dan panggilan yang dipakai\n3. Kata, singkatan, slang, dan tawa khas (kutip contohnya)\n4. Emoji dan tanda baca (seberapa sering, yang mana)\n5. Huruf besar/kecil dan ejaan\n6. Perbedaan gaya ke teman, klien/kerja, dan orang yang belum dikenal\n7. Kebiasaan lain yang membuat balasan terasa seperti Rilo\n8. Hal yang TIDAK pernah dilakukan Rilo`,
      },
    ],
  });
  fs.writeFileSync(config.profilePath, profile + '\n');
  return profile;
}

export function loadStyleProfile() {
  try {
    return fs.readFileSync(config.profilePath, 'utf8');
  } catch {
    return '(Profil gaya belum dibuat. Ikuti contoh balasan di bawah.)';
  }
}
