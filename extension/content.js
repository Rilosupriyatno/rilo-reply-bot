// Tombol "Draf Rilo" di threads.com.
// Cara pakai: buka percakapan pesan, (opsional) blok/sorot pesan yang mau dibalas, klik tombol.
// Draf diisi ke kotak ketik. Baca, edit kalau perlu, lalu tekan Kirim sendiri.
//
// Catatan: Threads tidak punya API untuk pesan, jadi ekstensi membaca tampilan halaman.
// Selector di bawah ditebak dari struktur umum halaman dan mungkin perlu disesuaikan.

(() => {
  if (window.__drafRilo) return;
  window.__drafRilo = true;

  let lastDraft = null; // { id, text }

  const isMessagesPage = () => /\/(messages|direct|inbox)/i.test(location.pathname);

  function findComposer() {
    const main = document.querySelector('[role="main"]') || document.body;
    const candidates = [
      ...main.querySelectorAll('[contenteditable="true"][role="textbox"], [contenteditable="true"], textarea'),
    ].filter((el) => el.offsetParent !== null);
    return candidates[candidates.length - 1] || null; // kotak ketik pesan biasanya yang paling bawah
  }

  function readConversation() {
    const selected = String(window.getSelection() || '').trim();
    const main = document.querySelector('[role="main"]') || document.body;
    const composer = findComposer();
    const texts = [];
    for (const el of main.querySelectorAll('div[dir="auto"], span[dir="auto"]')) {
      if (composer && composer.contains(el)) continue;
      if (el.querySelector('div[dir="auto"], span[dir="auto"]')) continue; // ambil elemen paling dalam saja
      const t = el.innerText.trim();
      if (t && t.length < 2000 && texts[texts.length - 1] !== t) texts.push(t);
    }
    const recent = texts.slice(-20);
    return {
      incoming: selected || recent.slice(-3).join('\n'),
      history: recent.join('\n'),
    };
  }

  function insertIntoComposer(text) {
    const box = findComposer();
    if (!box) return false;
    box.focus();
    if (box.tagName === 'TEXTAREA') {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
      setter.call(box, text);
      box.dispatchEvent(new Event('input', { bubbles: true }));
    } else {
      document.execCommand('selectAll', false);
      document.execCommand('insertText', false, text); // dipahami editor React
    }
    return true;
  }

  function toast(msg, ms = 4000) {
    let el = document.getElementById('draf-rilo-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'draf-rilo-toast';
      Object.assign(el.style, {
        position: 'fixed', right: '20px', bottom: '76px', maxWidth: '320px', padding: '10px 12px',
        background: '#111', color: '#fff', borderRadius: '10px', font: '13px system-ui', zIndex: 2147483647,
      });
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(el._t);
    el._t = setTimeout(() => (el.style.display = 'none'), ms);
  }

  async function onClick() {
    const { incoming, history } = readConversation();
    if (!incoming) return toast('Tidak menemukan pesan. Sorot pesan yang mau dibalas lalu klik lagi.');
    toast('Membuat draf…', 20000);
    const res = await chrome.runtime.sendMessage({ type: 'draft', payload: { incoming, history } });
    if (!res?.ok) return toast('Gagal: ' + (res?.error || 'tidak ada jawaban'));
    const { id, reply, needs_rilo, note } = res.data;
    lastDraft = { id, text: reply };
    if (!insertIntoComposer(reply)) {
      await navigator.clipboard.writeText(reply).catch(() => {});
      return toast('Kotak ketik tidak ketemu. Draf disalin ke clipboard.');
    }
    toast((needs_rilo ? '⚠️ Cek dulu, butuh info dari kamu. ' : 'Draf siap, cek lalu Kirim. ') + (note || ''), 8000);
  }

  // Saat Rilo menekan Enter di kotak ketik, laporkan teks final ke server supaya jadi contoh baru.
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Enter' || e.shiftKey || !lastDraft) return;
      const box = findComposer();
      if (!box || !box.contains(e.target)) return;
      const text = (box.value ?? box.innerText).trim();
      if (text) chrome.runtime.sendMessage({ type: 'sent', payload: { id: lastDraft.id, text } });
      lastDraft = null;
    },
    true
  );

  const btn = document.createElement('button');
  btn.textContent = '✍️ Draf Rilo';
  Object.assign(btn.style, {
    position: 'fixed', right: '20px', bottom: '20px', padding: '10px 14px', border: 'none', borderRadius: '999px',
    background: '#000', color: '#fff', font: '600 13px system-ui', cursor: 'pointer', zIndex: 2147483647,
    boxShadow: '0 2px 10px rgba(0,0,0,.3)', display: 'none',
  });
  btn.addEventListener('click', onClick);
  document.body.appendChild(btn);

  // Threads adalah SPA: tampilkan tombol hanya di halaman pesan
  setInterval(() => (btn.style.display = isMessagesPage() ? 'block' : 'none'), 1000);
})();
