// Parser untuk file "Ekspor chat" WhatsApp (tanpa media).
// Mendukung format Android ("12/03/24 21.15 - Nama: pesan") dan iOS ("[12/03/24 21.15.03] Nama: pesan").

const LINE_RE =
  /^‎?\[?(\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}),?\s+(\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s?[APap]\.?[Mm]\.?)?)\]?\s*(?:-\s)?([^:]{1,60}?):\s([\s\S]*)$/;

const SKIP_RE =
  /^(<Media (tidak disertakan|omitted)>|<Media omitted>|Pesan ini telah dihapus|This message was deleted|Anda menghapus pesan ini|You deleted this message|null|‎?(image|video|audio|sticker|GIF|document) omitted)$/i;

/** Ubah teks ekspor jadi daftar pesan {sender, text}. */
export function parseWhatsAppExport(raw) {
  const messages = [];
  for (const line of raw.replace(/\r\n/g, '\n').split('\n')) {
    const m = line.match(LINE_RE);
    if (m) {
      messages.push({ sender: m[3].trim(), text: m[4] });
    } else if (messages.length && line.trim()) {
      // baris lanjutan dari pesan multi-baris
      messages[messages.length - 1].text += '\n' + line;
    }
  }
  return messages
    .map((m) => ({ sender: m.sender.replace(/^‎/, ''), text: m.text.replace(/‎/g, '').trim() }))
    .filter((m) => m.text && !SKIP_RE.test(m.text));
}

/** Samarkan nomor HP, email, dan angka panjang (rekening, NIK) sebelum disimpan. */
export function redact(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(\+?62|0)8[\d\s-]{7,13}\d/g, '[nomor]')
    .replace(/\b\d{9,}\b/g, '[angka]')
    .replace(/https?:\/\/\S+/g, '[link]');
}

/**
 * Gabungkan pesan berurutan dari pengirim yang sama, lalu ambil pasangan
 * "pesan orang lain -> balasan saya".
 */
export function toReplyPairs(messages, myName, { contact = null, maxLen = 600 } = {}) {
  const me = myName.toLowerCase();
  const turns = [];
  for (const m of messages) {
    const isMe = m.sender.toLowerCase() === me;
    const last = turns[turns.length - 1];
    if (last && last.isMe === isMe) last.text += '\n' + m.text;
    else turns.push({ isMe, sender: m.sender, text: m.text });
  }
  const pairs = [];
  for (let i = 1; i < turns.length; i++) {
    const prev = turns[i - 1];
    const cur = turns[i];
    if (!prev.isMe && cur.isMe) {
      const incoming = redact(prev.text).slice(-maxLen);
      const reply = redact(cur.text).slice(0, maxLen);
      if (incoming.trim() && reply.trim()) {
        pairs.push({ source: 'whatsapp', contact: contact ?? prev.sender, incoming, reply });
      }
    }
  }
  return pairs;
}
