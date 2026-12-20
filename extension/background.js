// Match centre: 1xBet odds feed.
// Reads 1xBet's public football feed (the same calls eg1xbet.com makes, no login, nothing placed):
//   live: the main live list every 30 s, and every live league once a minute (all live football matches);
//   upcoming: every league once every 10 minutes (all upcoming football matches);
//   the match you open in Match centre: every market 1xBet lists for it, every 10 s while live (30 s before kickoff).
// Requests go one at a time with a pause between them: eg1xbet.com briefly stops answering a client that floods it
// or sends a malformed query. Any open 1xBet tab also hands over the feed responses it loads itself (hook.js).
importScripts('feed.js');

const DEF = { base: 'https://eg1xbet.com', q: { fcountry: '66', gr: '1557', ref: '1' } };
let S = null; // {base, q, live:{id:G}, pre:{id:G}, liveAt, sweepAt, preAt, err}
const load = async () => { if (S) return S; const r = await chrome.storage.local.get('mcx'); S = Object.assign({ ...DEF, live: {}, pre: {}, liveAt: 0, sweepAt: 0, preAt: 0, err: '' }, r.mcx || {}); delete S.evAt; return S; };
const save = () => chrome.storage.local.set({ mcx: S });
const sleep = ms => new Promise(r => setTimeout(r, ms));

const P = (o) => MCX.qs({ ...S.q, lng: 'en', ...o });
let lastReq = 0, cool = 0;
async function get(path, o) {
  if (Date.now() < cool) throw new Error('pausing after an error from 1xBet');
  const wait = lastReq + 300 - Date.now(); if (wait > 0) { lastReq += 300; await sleep(wait); } else lastReq = Date.now(); // at most ~3 requests a second
  const url = S.base + '/service-api/' + path + '?' + P(o);
  let r;
  try { r = await fetch(url, { headers: { accept: 'application/json' }, credentials: 'omit', cache: 'no-store' }); }
  catch (e) { cool = Date.now() + 60e3; throw new Error('1xBet not reachable: ' + e.message); }
  if (!r.ok) { if (r.status === 400 || r.status === 429 || r.status >= 500) cool = Date.now() + 60e3; throw new Error(path.split('/').pop() + ' HTTP ' + r.status); }
  return { url, j: await r.json() };
}
const MS = (l) => l ? `1.1.${l},2.1.${l},10.1.${l}` : '1.1,2.1,10.1';
const LIST = { cfView: 3, count: 50, grMode: 4 };

function takeList(arr, url, live, now) {
  const into = live ? S.live : S.pre;
  for (const g of Array.isArray(arr) ? arr : []) { const x = MCX.game(g, live, url, now); if (!x) continue;
    if (!live && !(x.s * 1000 > now - 60e3)) continue; // every upcoming game 1xBet lists, however far ahead
    into[x.id] = MCX.merge(into[x.id], x, live ? 90e3 : 12 * 60e3); } // a line 1xBet stopped listing drops out
}

async function pollLive() {
  const now = Date.now();
  const r = await get('main-live-feed/v3/games1x2', { ...LIST, selectedMs: MS() }); takeList(r.j, r.url, true, now);
  if (now - S.sweepAt > 55e3) { // every live league: all live football, not just the first 50
    const m = await get('main-live-feed/v3/leftMenuSports', { selectedMs: MS() });
    for (const l of MCX.ligas(m.j)) { try { const x = await get('main-live-feed/v3/games1x2', { ...LIST, selectedMs: MS(l.id) }); takeList(x.j, x.url, true, Date.now()); } catch (e) { if (Date.now() < cool) break; } }
    S.sweepAt = now;
  }
  for (const [id, g] of Object.entries(S.live)) if (Date.now() - g.at > 150e3) delete S.live[id]; // finished or no longer offered
  S.liveAt = now;
}

async function pollPre() {
  const now = Date.now();
  const r = await get('main-line-feed/v3/games1x2', { ...LIST, selectedMs: MS() }); takeList(r.j, r.url, false, now);
  const m = await get('main-line-feed/v3/leftMenuSports', { selectedMs: MS() });
  for (const l of MCX.ligas(m.j)) { try { const x = await get('main-line-feed/v3/games1x2', { ...LIST, selectedMs: MS(l.id) }); takeList(x.j, x.url, false, Date.now()); } catch (e) { if (Date.now() < cool) break; } }
  for (const [id, g] of Object.entries(S.pre)) if (g.s * 1000 < Date.now() - 60e3 || now - g.at > 30 * 60e3) delete S.pre[id]; // kicked off, or 1xBet stopped listing it
  S.preAt = now;
}

const busy = {};
const once = (k, fn) => busy[k] || (busy[k] = fn().finally(() => { busy[k] = null; }));
async function tick(force) {
  await load(); const errs = {};
  const live = (force || Date.now() - S.liveAt > 25e3) ? once('live', () => pollLive().then(() => { S.errLive = ''; }, e => { S.errLive = 'live: ' + e.message; })) : null;
  const pre = (force || Date.now() - S.preAt > 10 * 60e3) ? once('pre', () => pollPre().then(() => { S.errPre = ''; }, e => { S.errPre = 'upcoming: ' + e.message; })) : null;
  await (live || Promise.resolve()); // the upcoming sweep keeps going in the background
  if (pre) pre.then(() => { S.err = [S.errLive, S.errPre].filter(Boolean).join('; '); save(); badge(); });
  S.err = [S.errLive, S.errPre].filter(Boolean).join('; ');
  await save(); badge();
}
function badge() {
  const n = Object.keys(S.live).length, fresh = Date.now() - S.liveAt < 90e3;
  chrome.action.setBadgeBackgroundColor({ color: S.err && !fresh ? '#ff4d5e' : '#2fe6a5' });
  chrome.action.setBadgeText({ text: S.err && !fresh ? '!' : String(n) });
  chrome.action.setTitle({ title: `Match centre 1xBet feed\n${n} live, ${Object.keys(S.pre).length} upcoming football games\nfrom ${S.base}${S.err ? '\nLast error: ' + S.err : ''}` });
}
// What the app gets. Every game keeps 1xBet's game id, its feed timestamp and each price's market id.
// Upcoming: every game 1xBet lists, soonest first; per-price times dropped when they equal the game's time, to stay small.
function payload() {
  const now = Date.now();
  const pre = Object.values(S.pre).sort((a, b) => a.s - b.s).slice(0, 3000)
    .map(g => { const t = {}; for (const c in g.t) if (g.t[c] !== g.at) t[c] = g.t[c]; return { ...g, t }; });
  return { v: 2, at: Math.max(S.liveAt, S.preAt), src: S.base.replace(/^https?:\/\//, '') + ' feed', base: S.base,
    liveAt: S.liveAt, preAt: S.preAt, games: Object.values(S.live).sort((a, b) => MCX.rank(a.l) - MCX.rank(b.l)).slice(0, 250), pre, err: S.err || '' };
}

// Every market for one game, on request from the app. Cached briefly so two open tabs don't double the load.
const fullCache = {};
async function fullMarkets(id, live) {
  const c = fullCache[id], max = live ? 8e3 : 25e3;
  if (c && Date.now() - c.at < max) return c;
  const r = await get((live ? 'main-live-feed' : 'main-line-feed') + '/v3/gameEvents', { cfView: 3, countEvents: 250, gameId: id, grMode: 4, marketType: 1, supportedSpecialType: 1 });
  const at = Date.now(), into = live ? S.live : S.pre;
  if (into[id]) into[id] = MCX.events(r.j, into[id], r.url, at); // the main prices get this fresh read too
  const sc = r.j.scores || {};
  return (fullCache[id] = { id, live, at, url: r.url.replace(/^https?:\/\/[^/]+/, '').split('?')[0], sc: live && r.j.scores ? [+sc.scoreOpp1 || 0, +sc.scoreOpp2 || 0] : null, rows: MCX.full(r.j) });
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
  if (msg.full) { // every market for the match open in Match centre
    (async () => { await load(); try { reply({ full: await fullMarkets(+msg.full.id, !!msg.full.live) }); } catch (e) { reply({ full: { id: +msg.full.id, err: e.message } }); } })();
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
        if (/\/games1x2$|\/topgames1x2$/i.test(u.pathname) && Array.isArray(body)) takeList(body, url, live, at);
        else if (/\/gameEvents$/i.test(u.pathname) && body) {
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
