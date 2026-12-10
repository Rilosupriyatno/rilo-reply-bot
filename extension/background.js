// Panggilan ke server bot dilakukan di sini (bukan di halaman threads.com) supaya token tidak terlihat oleh halaman.
async function callServer(path, body) {
  const { serverUrl, token } = await chrome.storage.sync.get(['serverUrl', 'token']);
  if (!serverUrl || !token) throw new Error('Isi alamat server dan token di halaman Options ekstensi.');
  const res = await fetch(serverUrl.replace(/\/$/, '') + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || `Server error ${res.status}`);
  return json;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  const path = msg.type === 'draft' ? '/ext/draft' : msg.type === 'sent' ? '/ext/sent' : null;
  if (!path) return false;
  callServer(path, msg.payload)
    .then((data) => sendResponse({ ok: true, data }))
    .catch((e) => sendResponse({ ok: false, error: e.message }));
  return true; // jawaban async
});
