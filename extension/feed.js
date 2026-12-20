// Reads 1xBet's own football feed (the same calls the eg1xbet.com page makes) and turns each game into
// {id, cid, h, a, s, l, lid, live, sc, min, at, url, m:{code:price}, k:{code:marketId}}.
// Market ids are 1xBet's own: "<groupId>-<type>[-<line>]", e.g. "1-1" is W1 in 1X2, "17-9-2.5" is Over 2.5.
// Endpoints (found by watching eg1xbet.com's network traffic, Dec 2026):
//   /service-api/main-line-feed/v3/games1x2   upcoming games with main markets (count max 50)
//   /service-api/main-live-feed/v3/games1x2   live games with main markets
//   /service-api/main-l(ine|ive)-feed/v3/gameEvents?gameId=   every market for one game
//   /service-api/main-line-feed/v3/leftMenuSports   leagues
// The query parameters must be in alphabetical order or the feed answers 400.
var MCX = (function () {
  const f = x => String(+x);
  // type -> app market code. Checked against 1xBet's market dictionary (bets_model_short_en_0.json).
  const code = (t, p) => {
    p = p == null ? 0 : +p;
    switch (t) {
      case 1: return '1'; case 2: return 'X'; case 3: return '2';           // 1X2: W1, X, W2
      case 4: return '1X'; case 5: return '12'; case 6: return 'X2';        // Double chance
      case 7: case 3829: return 'AH1:' + f(p);                               // Handicap / Asian handicap, team 1 line
      case 8: case 3830: return 'AH2:' + f(p);                               // team 2 line (its own sign)
      case 9: case 3827: return 'O' + f(p); case 10: case 3828: return 'U' + f(p); // Total / Asian total
      case 11: return 'HO:' + f(p); case 12: return 'HU:' + f(p);           // Total 1 (home team goals)
      case 13: return 'AO:' + f(p); case 14: return 'AU:' + f(p);           // Total 2 (away team goals)
      case 180: return 'BTTS-Y'; case 181: return 'BTTS-N';                 // Both teams to score
    }
    return null;
  };
  // Leagues that are not real football matches (stat specials, player duels, esports). Everything else is kept:
  // every real league, women's and youth included.
  const BAD = /Alternative|Statistic|Team vs Player|Duel of the players|Esport|eSport|Cyber|FIFA\.|eFootball|Fantasy|Special|Simulated|Virtual|Short Football|Penalty Shootout|Long-term/i;
  const TOP = [/England\. Premier League$/, /Spain\. La ?Liga$/, /Italy\. Serie A$/, /Germany\. Bundesliga$/, /France\. Ligue 1$/, /Champions League/, /Europa League/, /Conference League/, /England\. (FA Cup|EFL Cup|League Cup|Carabao|Championship|Community Shield)/, /Spain\. (Copa del Rey|Super ?Cup)/, /Italy\. (Coppa Italia|Super ?Cup|Cup)/, /Germany\. (DFB|Cup|Super ?Cup)/, /France\. (Coupe de France|Cup|Super ?Cup)/, /Saudi Arabia\./, /Egypt\./, /CAF|Confederation Cup/, /Africa(n)? Cup of Nations|AFCON/, /World Cup/, /Asian Cup/, /Nations League/, /European Championship|EURO \d|Euro \d/, /Netherlands\. Eredivisie$/, /Portugal\. Primeira/, /Turkey\. Super/, /Club Friendlies|International|National Teams/];
  // 0.. for the main leagues (refreshed first), 50 for every other real league, 99 for non-matches.
  const rank = name => { if (BAD.test(name || '')) return 99; const i = TOP.findIndex(r => r.test(name || '')); return i < 0 ? 50 : i; };
  // Prices from one game's eventGroups. The main line of each market is marked isCenter; we keep every line.
  function prices(groups, m, k, t, at) {
    for (const g of groups || []) for (const col of g.events || []) for (const e of col) {
      const c = code(e.type, e.parameter); if (!c || !(e.cf > 1)) continue;
      if (m[c] != null) continue; // same bet listed twice (main block and line block): same price
      m[c] = Math.round(e.cf * 1000) / 1000; k[c] = g.groupId + '-' + e.type + (e.parameter != null ? '-' + f(e.parameter) : ''); t[c] = at;
    }
  }
  // Newer price per market wins. Live prices older than maxAge are dropped (the line may be gone).
  function merge(old, x, maxAge) {
    if (!old) return x; const now = x.at, m = {}, k = {}, t = {};
    for (const c of Object.keys(old.m || {})) if (!maxAge || now - ((old.t || {})[c] || old.at) <= maxAge) { m[c] = old.m[c]; k[c] = old.k[c]; t[c] = (old.t || {})[c] || old.at; }
    for (const c of Object.keys(x.m)) if (!(t[c] > x.t[c])) { m[c] = x.m[c]; k[c] = x.k[c]; t[c] = x.t[c]; }
    return { ...old, ...x, at: Math.max(old.at || 0, x.at), m, k, t };
  }
  function game(g, live, url, at) {
    if (!g || !g.opponent1 || !g.opponent2 || (g.sport && g.sport.id !== 1)) return null;
    const h = g.opponent1.fullName || '', a = g.opponent2.fullName || '', l = (g.liga && g.liga.name) || '';
    if (!h || !a || /\((corners|cards|bookings|shots|offsides|fouls|throw|goal kicks|stat|special)/i.test(h + a) || BAD.test(l)) return null; // pseudo-games, not real teams
    const m = {}, k = {}, t = {}; prices(g.eventGroups, m, k, t, at); prices(g.centralBlockEventGroups, m, k, t, at);
    const sc = g.scores || {};
    return { id: g.id, cid: g.constId, h, a, s: g.startTs, l, lid: g.liga && g.liga.id, live: !!live,
      sc: live ? [+sc.scoreOpp1 || 0, +sc.scoreOpp2 || 0] : null, min: live && sc.timer ? Math.floor((sc.timer.timeSec || 0) / 60) : null,
      at, url: url.replace(/^https?:\/\/[^/]+/, '').split('?')[0], m, k, t };
  }
  // gameEvents has no team names: it only updates the prices of a game we already have.
  function events(j, base, url, at) {
    if (!j || !base) return base; const m = {}, k = {}, t = {}; prices(j.eventGroups, m, k, t, at);
    if (!Object.keys(m).length) return base;
    const sc = j.scores || {};
    // A full read of the game: every line it lists is current, lines it no longer lists are dropped.
    return { ...base, m, k, t, at, url: url.replace(/^https?:\/\/[^/]+/, '').split('?')[0],
      sc: base.live && j.scores ? [+sc.scoreOpp1 || 0, +sc.scoreOpp2 || 0] : base.sc, min: base.live && sc.timer ? Math.floor((sc.timer.timeSec || 0) / 60) : base.min };
  }
  // Sorted query string, as the feed requires.
  const qs = o => Object.keys(o).sort((x, y) => x.toLowerCase() < y.toLowerCase() ? -1 : 1).map(x => x + '=' + o[x]).join('&');
  function ligas(menu) {
    const out = new Map();
    for (const sec of menu || []) for (const sp of sec.sports || []) if (sp.id === 1) for (const l of sp.ligas || []) for (const x of (l.subLigas || [l])) if (x.id && !out.has(x.id)) out.set(x.id, x); // countries group their leagues in subLigas
    return [...out.values()].map(l => [rank(l.name), l]).filter(x => x[0] < 99).sort((x, y) => x[0] - y[0]).map(x => x[1]);
  }
  // Every market 1xBet lists for one game, sub-games included (1st half, corners, cards, shots...), exactly as the feed
  // gives it: one row per price {s: sub-game name, sid: sub-game id, g: groupId, t: type, p: line, pp: line as 1xBet prints it, cf}.
  // The app names each row from 1xBet's own market dictionary. Market id = "<sid>/<g>-<t>[-<p>]".
  function full(j) {
    const subs = [{ s: 'Regular time', sid: j.id, groups: j.eventGroups }, ...(j.subGamesForMainGame || []).map(x => ({ s: x.subGameName || 'Sub-game', sid: x.id, groups: x.eventGroups }))];
    const rows = [];
    for (const sub of subs) for (const g of sub.groups || []) for (const col of g.events || []) for (const e of col) {
      if (!(e.cf > 1)) continue;
      rows.push({ s: sub.s, sid: sub.sid, g: g.groupId, t: e.type, p: e.parameter == null ? null : +e.parameter, pp: ((e.eventParams && e.eventParams.params) || []).join(' '), cf: e.cf });
    }
    return rows;
  }
  return { code, game, events, merge, qs, ligas, rank, full, BAD };
})();
if (typeof module !== 'undefined') module.exports = MCX;
