const $ = (id) => document.getElementById(id);
chrome.storage.sync.get(['serverUrl', 'token']).then((v) => {
  $('serverUrl').value = v.serverUrl || 'http://localhost:3000';
  $('token').value = v.token || '';
});
$('save').addEventListener('click', async () => {
  const serverUrl = $('serverUrl').value.trim().replace(/\/$/, '');
  const origin = new URL(serverUrl).origin + '/*';
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) return ($('status').textContent = 'Izin akses server ditolak.');
  await chrome.storage.sync.set({ serverUrl, token: $('token').value.trim() });
  $('status').textContent = 'Tersimpan ✓';
});
