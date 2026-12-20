// On a 1xBet tab: pass the feed responses hook.js copied to the extension's background worker.
window.addEventListener('message', ev => {
  if (ev.source !== window || !ev.data || !ev.data.__mcxcap) return;
  try { chrome.runtime.sendMessage({ cap: ev.data.__mcxcap }); } catch (e) {}
});
