'use strict';
const msg = (key, fallback) => globalThis.chrome?.i18n?.getMessage(key) || fallback;
document.documentElement.lang = globalThis.chrome?.i18n?.getUILanguage?.()?.startsWith('de') ? 'de' : 'en';
for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = msg(element.dataset.i18n, element.textContent);

function done() {
  document.getElementById('ask').hidden = true;
  const note = document.getElementById('done');
  note.hidden = false;
  note.focus();
}
document.getElementById('agree').addEventListener('click', async () => {
  await chrome.storage.sync.set({ enabled: true });
  await chrome.storage.local.set({ consent: true });
  done();
});
document.getElementById('later').addEventListener('click', () => window.close());
chrome.storage.local.get({ consent: false }).then(({ consent }) => { if (consent) done(); });
