// On the Match centre page: ask the extension for the latest 1xBet prices and pass them into the app.
const send = d => { if (d) window.postMessage({ mcx: d }, location.origin); };
const ask = () => { try { chrome.runtime.sendMessage({ want: 1 }, r => { if (chrome.runtime.lastError) return; send(r && r.mcx); }); } catch (e) {} };
document.documentElement.dataset.mcext = '2';
window.addEventListener('load', ask);
setInterval(() => { if (document.visibilityState === 'visible') ask(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') ask(); });
