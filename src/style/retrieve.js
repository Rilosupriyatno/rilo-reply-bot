// Pencarian contoh balasan yang mirip dengan pesan masuk.
// Versi pertama memakai BM25 sederhana (tanpa layanan embedding), cukup untuk ribuan contoh.

const STOP = new Set(
  'yang dan di ke dari ini itu aja ya ga gak nggak tidak udah sudah ada apa kok sih deh dong kan juga atau untuk dengan buat lagi mau bisa jadi aku saya kamu lu gue gw km ak the a to is of and in it you i'.split(' ')
);

export function tokenize(text) {
  return (text.toLowerCase().normalize('NFKD').match(/[\p{L}\p{N}]+/gu) || [])
    .map((t) => t.replace(/(.)\1{2,}/g, '$1$1')) // "bangettt" -> "bangett"
    .filter((t) => t.length > 1 && !STOP.has(t));
}

export class ExampleIndex {
  constructor(examples) {
    this.docs = examples.map((e) => ({ ...e, tokens: tokenize(e.incoming) }));
    this.df = new Map();
    for (const d of this.docs) for (const t of new Set(d.tokens)) this.df.set(t, (this.df.get(t) || 0) + 1);
    this.avgLen = this.docs.reduce((s, d) => s + d.tokens.length, 0) / (this.docs.length || 1);
  }

  search(query, { k = 12, source = null } = {}) {
    const q = [...new Set(tokenize(query))];
    const N = this.docs.length;
    const k1 = 1.2, b = 0.75;
    const scored = [];
    for (const d of this.docs) {
      if (source && d.source !== source) continue;
      let score = 0;
      for (const t of q) {
        const tf = d.tokens.filter((x) => x === t).length;
        if (!tf) continue;
        const df = this.df.get(t) || 0;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        score += (idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * d.tokens.length) / (this.avgLen || 1)));
      }
      if (score > 0) scored.push({ score, d });
    }
    scored.sort((a, b2) => b2.score - a.score);
    return scored.slice(0, k).map((s) => s.d);
  }

  /** Contoh acak untuk melengkapi bila hasil pencarian sedikit (supaya gaya umum tetap terlihat). */
  sample(n, exclude = new Set()) {
    const pool = this.docs.filter((d) => !exclude.has(d.id));
    const out = [];
    for (let i = 0; i < n && pool.length; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out;
  }
}
