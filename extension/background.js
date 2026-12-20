// Holds the latest 1xBet prices and hands them to every open Match centre tab.
let leader = null, leaderAt = 0, last = null;
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tabId = sender.tab && sender.tab.id;
  if (msg.claim) { // only one 1xBet tab reads the feed at a time
    if (!leader || leader === tabId || Date.now() - leaderAt > 75000) { leader = tabId; leaderAt = Date.now(); reply({ run: true }); }
    else reply({ run: false });
    return;
  }
  if (msg.mcx) {
    if (tabId === leader) leaderAt = Date.now();
    last = msg.mcx;
    chrome.action.setBadgeBackgroundColor({ color: msg.mcx.err ? '#ff4d5e' : '#2fe6a5' });
    chrome.action.setBadgeText({ text: msg.mcx.err ? '!' : String(msg.mcx.games.length) });
    chrome.tabs.query({}, tabs => { for (const t of tabs) chrome.tabs.sendMessage(t.id, { mcx: last }).catch(() => {}); });
    return;
  }
  if (msg.want) { reply({ mcx: last }); return; }
});
chrome.tabs.onRemoved.addListener(id => { if (id === leader) leader = null; });
