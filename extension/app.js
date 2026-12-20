// On the Match centre page: pass 1xBet prices from the extension into the app.
const send = d => { if (d) window.postMessage({ mcx: d }, location.origin); };
chrome.runtime.onMessage.addListener(m => { if (m.mcx) send(m.mcx); });
window.addEventListener('load', () => { chrome.runtime.sendMessage({ want: 1 }, r => send(r && r.mcx)); document.documentElement.dataset.mcext = '1'; });
