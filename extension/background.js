// Match centre: 1xBet odds feed.
// Every 30 seconds this reads 1xBet's public football feed (the same calls eg1xbet.com makes, no login, nothing placed)
// and keeps the latest prices. Any open 1xBet tab also hands over the feed responses it loads itself (hook.js),
// and the fresher copy of each game wins. Match centre tabs ask for the prices (app.js).
importScripts('feed.js');

const DEF = { base: 'https://eg1xbet.com', q: { fcountry: '66', gr: '1557', ref: '1' } };
let S = null; // {base, q, live:{id:G}, pre:{id:G}, liveAt, preAt, evAt:{id:ms}, err, errAt}
const load = async () => { if (S) return S; const r = await chrome.storage.local.get('mcx'); S = Object.assign({ ...DEF, live: {}, pre: {}, liveAt: 0, preAt: 0, evAt: {}, err: '' }, r.mcx || {}); return S; };
const save = () => chrome.storage.local.set({ mcx: S });

const P = (o) => MCX.qs({ ...S.q, lng: 'en', ...o });
async function get(path, o) {
  const url = S.base + '/service-api/' + path + '?' + P(o);
  const r = await fetch(url, { headers: { accept: 'application/json' }, credentials: 'omit', cache: 'no-store' });
  if (!r.ok) throw new Error(path.split('/').pop() + ' HTTP ' + r.status);
  return { url, j: await r.json() };
}
const MS = (l) => l ? `1.1.${l},2.1.${l},10.1.${l}` : '1.1,2.1,10.1';

async function pollLive() {
  const now = Date.now();
  const { url, j } = await get('main-live-feed/v3/games1x2', { cfView: 3, count: 50, grMode: 4, selectedMs: MS() });
  const live = {};
  for (const g of Array.isArray(j) ? j : []) { const x = MCX.game(g, true, url, now); if (x) live[x.id] = MCX.merge(S.live[x.id], x, 90e3); }
  // Every market for live games in the main leagues, each game at most once a minute.
  const deep = Object.values(live).filter(x => MCX.rank(x.l) < 99).sort((a, b) => MCX.rank(a.l) - MCX.rank(b.l)).slice(0, 24)
    .filter(x => now - (S.evAt[x.id] || 0) > 55e3);
  for (let i = 0; i < deep.length; i += 6) await Promise.all(deep.slice(i, i + 6).map(async x => {
    try { const r = await get('main-live-feed/v3/gameEvents', { cfView: 3, countEvents: 250, gameId: x.id, grMode: 4, marketType: 1, supportedSpecialType: 1 });
      live[x.id] = MCX.events(r.j, live[x.id], r.url, Date.now()); S.evAt[x.id] = Date.now(); } catch (e) {}
  }));
  S.live = live; S.liveAt = now;
}

async function pollPre() {
  const now = Date.now(), pre = {};
  const add = (arr, url) => { for (const g of Array.isArray(arr) ? arr : []) { const x = MCX.game(g, false, url, now); if (x && x.s * 1000 > now - 60e3 && x.s * 1000 < now + 8 * 864e5) pre[x.id] = x; } };
  const top = await get('main-line-feed/v3/games1x2', { cfView: 3, count: 50, grMode: 4, selectedMs: MS() }); add(top.j, top.url);
  let ligas = [];
  try { const m = await get('main-line-feed/v3/leftMenuSports', { selectedMs: MS() }); ligas = MCX.ligas(m.j).slice(0, 45); } catch (e) {}
  for (let i = 0; i < ligas.length; i += 5) await Promise.all(ligas.slice(i, i + 5).map(async l => {
    try { const r = await get('main-line-feed/v3/games1x2', { cfView: 3, count: 50, grMode: 4, selectedMs: MS(l.id) }); add(r.j, r.url); } catch (e) {}
  }));
  if (!Object.keys(pre).length) throw new Error('upcoming feed returned no football games');
  S.pre = pre; S.preAt = now;
}

let busy = null;
async function tick(force) {
  await load();
  if (busy) return busy;
  busy = (async () => {
    const errs = [];
    if (force || Date.now() - S.liveAt > 25e3) { try { await pollLive(); } catch (e) { errs.push('live: ' + e.message); } }
    if (force || Date.now() - S.preAt > 5 * 60e3) { try { await pollPre(); } catch (e) { errs.push('upcoming: ' + e.message); } }
    S.err = errs.join('; '); if (errs.length) S.errAt = Date.now();
    await save(); badge();
  })().finally(() => { busy = null; });
  return busy;
}
function badge() {
  const n = Object.keys(S.live).length, fresh = Date.now() - S.liveAt < 90e3;
  chrome.action.setBadgeBackgroundColor({ color: S.err && !fresh ? '#ff4d5e' : '#2fe6a5' });
  chrome.action.setBadgeText({ text: S.err && !fresh ? '!' : String(n) });
  chrome.action.setTitle({ title: `Match centre 1xBet feed\n${n} live, ${Object.keys(S.pre).length} upcoming football games\nfrom ${S.base}${S.err ? '\nLast error: ' + S.err : ''}` });
}
// What the app gets. Every game keeps 1xBet's game id, its feed timestamp and each price's market id.
function payload() {
  const keep = (o, max) => Object.values(o).sort((a, b) => MCX.rank(a.l) - MCX.rank(b.l)).slice(0, max);
  return { v: 2, at: Math.max(S.liveAt, S.preAt), src: S.base.replace(/^https?:\/\//, '') + ' feed', base: S.base,
    liveAt: S.liveAt, preAt: S.preAt, games: keep(S.live, 150), pre: keep(S.pre, 800), err: S.err || '' };
}

chrome.alarms.create('tick', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'tick') tick(); });
chrome.runtime.onInstalled.addListener(() => tick(true));
chrome.runtime.onStartup.addListener(() => tick(true));

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg.want) { // from a Match centre tab
    (async () => { await load(); if (Date.now() - S.liveAt > 40e3 || !S.preAt) await tick(); reply({ mcx: payload() }); })();
    return true;
  }
  if (msg.cap) { // a feed response the 1xBet tab loaded itself
    (async () => {
      await load(); const { url, body, at } = msg.cap;
      try {
        const u = new URL(url);
        if (/1xbet/i.test(u.hostname) && u.origin !== S.base) S.base = u.origin; // follow the mirror the user actually uses
        for (const k of ['fcountry', 'gr', 'ref']) if (u.searchParams.get(k)) S.q[k] = u.searchParams.get(k);
        const live = /main-live-feed/.test(u.pathname);
        if (/\/games1x2$|\/topgames1x2$/i.test(u.pathname) && Array.isArray(body)) {
          for (const g of body) { const x = MCX.game(g, live, url, at); if (!x) continue; const into = live ? S.live : S.pre; const old = into[x.id];
            into[x.id] = MCX.merge(old, x, live ? 90e3 : 0); }
        } else if (/\/gameEvents$/i.test(u.pathname) && body) {
          const id = +u.searchParams.get('gameId'), into = live ? S.live : S.pre, old = into[id] || Object.values(into).find(g => g.cid === id);
          if (old && old.at <= at) into[old.id] = MCX.events(body, old, url, at);
        }
        await save();
      } catch (e) {}
    })();
    return;
  }
  if (msg.poke) { tick(true).then(() => reply({ ok: 1, err: S.err })); return true; }
});
