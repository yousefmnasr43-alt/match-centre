// On a 1xBet tab: read the same public line and live feeds the 1xBet page itself uses (no login), every 30 seconds.
(() => {
  const Q = '&lng=en&country=1', f = x => String(+x);
  const WANT = /Premier League|La Liga|Serie A|Bundesliga|Ligue 1|Champions League|Europa|Conference League|Saudi|FA Cup|EFL Cup|League Cup|Copa del Rey|Coppa Italia|DFB|Coupe de France|Super Cup|Confederation Cup|CAF|AFC|Nations|World Cup|Africa Cup|Asian Cup|Friendl|Qualif/i;
  const BAD = /Alternative|Statistic|Team vs Player|Corners|Cards|Bookings|Esport|eSport|Cyber|FIFA\.|eFootball|Fantasy|Special|Short|Penalt|Women|U1\d|U2\d|Reserve|Youth/i;
  const TOP = [/England\. Premier League$/, /Spain\. La ?Liga$/, /Italy\. Serie A$/, /Germany\. Bundesliga$/, /France\. Ligue 1$/, /Champions League/, /Europa League/, /Conference League/, /England\. (FA Cup|EFL Cup|League Cup|Carabao|Community Shield)/, /Spain\. (Copa del Rey|Super ?Cup)/, /Italy\. (Coppa Italia|Super ?Cup|Cup)/, /Germany\. (DFB|Cup|Super ?Cup)/, /France\. (Coupe de France|Cup|Super ?Cup)/, /Saudi Arabia\./, /CAF|Confederation Cup/, /Africa(n)? Cup of Nations|AFCON/, /World Cup/, /Asian Cup/, /Nations League/, /European Championship|EURO \d|Euro \d/, /International|Friendl|National Teams/];
  const codes = (ge, o = {}, ah) => {
    const put = (k, c) => { if (c > 1) o[k] = Math.round(c * 1000) / 1000; };
    for (const g of ge || []) for (const col of g.E || []) for (const e of col) {
      const t = e.T, v = e.P == null ? 0 : e.P, c = e.C;
      if (t >= 1 && t <= 3) put(['1', 'X', '2'][t - 1], c); else if (t === 4) put('1X', c); else if (t === 5) put('12', c); else if (t === 6) put('X2', c);
      else if (t === 180) put('BTTS-Y', c); else if (t === 181) put('BTTS-N', c); else if (t === 9 || t === 3827) put('O' + f(v), c); else if (t === 10 || t === 3828) put('U' + f(v), c);
      else if (t === 7 || t === 3829) { if (!v) put('DNB1', c); if (ah) put('AH1:' + f(v), c); } else if (t === 8 || t === 3830) { if (!v) put('DNB2', c); if (ah) put('AH2:' + f(v), c); }
      else if (t === 11) put('HO:' + f(v), c); else if (t === 12) put('HU:' + f(v), c); else if (t === 13) put('AO:' + f(v), c); else if (t === 14) put('AU:' + f(v), c);
    }
    return o;
  };
  const good = {};
  const SEEN=window.__mcxSeen||(window.__mcxSeen=new Set());try{performance.setResourceTimingBufferSize(5000)}catch{}
  try{if(!window.__mcxHook){window.__mcxHook=1;const of=window.fetch;window.fetch=function(u,...a){try{SEEN.add(String(u&&u.url||u))}catch{}return of.call(this,u,...a)};const oo=XMLHttpRequest.prototype.open;XMLHttpRequest.prototype.open=function(m,u,...a){try{SEEN.add(String(u))}catch{}return oo.call(this,m,u,...a)}}}catch{}
  const disc=()=>{const abs=u=>{try{return new URL(u,location.href).href}catch{return ''}};const all=[...new Set([...performance.getEntriesByType('resource').map(e=>e.name),...[...SEEN].map(abs)])].filter(Boolean);
    let pre=null,extra='';for(const u of all){const m=u.match(/^(.*\/)(LiveFeed|LineFeed)\/[^/?]+\?(.*)$/i);if(m){pre=m[1];const q=new URLSearchParams(m[3]);const keep=['partner','gr','country','lng','ref','tz','virtualSports','noFilterBlockEvent'];extra=keep.filter(k=>q.has(k)).map(k=>'&'+k+'='+encodeURIComponent(q.get(k))).join('');break}}
    const api=all.filter(u=>!/\.(js|css|png|jpe?g|svg|gif|webp|woff2?|ico)(\?|$)/i.test(u)&&/api|feed|line|live|zip|odds|event|game|champ|sport/i.test(u)).map(u=>u.replace(/^https?:\/\//,'').slice(0,90));
    return {pre,extra,seen:[...new Set(api)].slice(0,6)}};
  const get = async (feed, p) => {
    let err; const d = disc(), q2 = d.extra ? d.extra.replace(/&lng=[^&]*/, '') + '&lng=en' : Q;
    for (const b of good[feed] ? [good[feed]] : [...(d.pre ? [d.pre + feed + '/'] : []), location.origin + '/service-api/' + feed + '/', location.origin + '/' + feed + '/']) {
      try { const r = await fetch(b + p + (good[feed] ? good.q : q2), { headers: { accept: 'application/json' } }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json(); good[feed] = b; good.q = q2; return j.Value; } catch (e) { err = e; }
    }
    const dd = disc(); throw new Error((err && err.message || err) + (dd.seen.length ? '; page uses ' + dd.seen.join(' , ') : '; no feed calls seen on this page'));
  };
  const domScrape=()=>{const isOdd=t=>/^\d{1,3}[.,]\d{2,3}$/.test(t),isLine=t=>/^[+-]?\d{1,2}([.,](5|25|75|0))?$/.test(t);
    const vis=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0};
    const NOTNAME=/^(total|handicap|over|under|draw|more|less|live|1x2|double chance|both teams|bet|odds|markets?|\+\d+|[0-9:'’ +.-]+|half|time|corner|card|w1|w2|x|1x|12|x2)$/i;
    const leaves=[...document.querySelectorAll('body *')].filter(el=>!el.children.length&&el.textContent.trim()&&vis(el));
    const oddEls=leaves.filter(el=>isOdd(el.textContent.trim()));const rows=new Set();
    for(const o of oddEls){let a=o.parentElement;for(let d=0;d<12&&a&&a!==document.body;d++,a=a.parentElement){const ls=[...a.querySelectorAll('*')].filter(e=>!e.children.length);const n=ls.filter(e=>isOdd(e.textContent.trim())).length;if(n<3)continue;const names=ls.filter(e=>{const t=e.textContent.trim();return t.length>=3&&t.length<=40&&/\p{L}{3}/u.test(t)&&!NOTNAME.test(t)});if(names.length>=2){rows.add(a);break}}}
    const small=[...rows].filter(r=>![...rows].some(x=>x!==r&&r.contains(x)));const out=[];
    for(const r of small){const ls=[...r.querySelectorAll('*')].filter(e=>!e.children.length&&e.textContent.trim());const names=[];for(const e of ls){const t=e.textContent.trim();if(t.length>=3&&t.length<=40&&/\p{L}{3}/u.test(t)&&!NOTNAME.test(t)&&!names.includes(t))names.push(t);if(names.length===2)break}
      if(names.length<2)continue;const toks=ls.map(e=>e.textContent.trim().replace(',','.')).filter(t=>isOdd(t)||isLine(t));const od=toks.filter(isOdd).map(Number);if(od.length<3||!((1/od[0]+1/od[1]+1/od[2])>.98&&(1/od[0]+1/od[1]+1/od[2])<1.2))continue;
      const m={'1':od[0],X:od[1],'2':od[2]};if(od.length>=6&&od[3]<od[0]+.01&&od[5]<od[2]+.01){m['1X']=od[3];m['12']=od[4];m['X2']=od[5]}
      for(let i=1;i+1<toks.length;i++)if(isLine(toks[i])&&!isOdd(toks[i])&&isOdd(toks[i-1])&&isOdd(toks[i+1])&&/\.5$/.test(toks[i])){m['O'+(+toks[i])]=+toks[i-1];m['U'+(+toks[i])]=+toks[i+1];break}
      out.push({h:names[0],a:names[1],s:0,sc:null,m})}
    return out};
  let pre = [], preAt = 0, busy = 0;
  async function prematch() {
    const rank = c => { const L = c.L || ''; if (BAD.test(L)) return 99; const i = TOP.findIndex(r => r.test(L)); return i < 0 ? 99 : i; };
    const champs = ((await get('LineFeed', 'GetChampsZip?sport=1')) || []).map(c => [rank(c), c]).filter(x => x[0] < 99).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 90), now = Date.now() / 1000, out = [];
    for (let k = 0; k < champs.length; k += 6) await Promise.all(champs.slice(k, k + 6).map(async c => {
      try { for (const g of (await get('LineFeed', 'Get1x2_VZip?sports=1&champs=' + c.LI + '&count=50&mode=4&getEmpty=true')) || []) {
        if (!g.O1 || !g.O2 || /[()]/.test(g.O1 + g.O2) || !(g.S > now - 600 && g.S < now + 56 * 3600)) continue;
        const m = codes([{ E: (g.E || []).map(x => [x]) }], {}, 1); if (m['1']) out.push({ h: g.O1, a: g.O2, s: g.S, l: c.L, m });
      } } catch {}
    }));
    pre = out; preAt = Date.now();
  }
  async function run() {
    if (busy) return; busy = 1;
    try {
      const ok = await chrome.runtime.sendMessage({ claim: 1 }); if (!ok || !ok.run) { busy = 0; return; }
      let preErr = '', liveErr = '', games = [];
      if (Date.now() - preAt > 8 * 60e3) { try { await prematch(); } catch (e) { preErr = e.message || String(e); } }
      try {
        const all = (await get('LiveFeed', 'Get1x2_VZip?sports=1&count=100&mode=4&getEmpty=true')) || [];
        const gs = all.filter(g => g.O1 && g.O2 && !/[()]/.test(g.O1 + g.O2) && !BAD.test(g.L || '')).sort((a, b) => WANT.test(b.L || '') - WANT.test(a.L || '')).slice(0, 80);
        let i = 0;
        const one = async g => {
          let m = {};
          if (WANT.test(g.L || '') && i++ < 30) { try { const d = await get('LiveFeed', 'GetGameZip?id=' + g.I + '&isSubGames=true&GroupEvents=true&countevents=250&grMode=4'); m = codes(d && d.GE); } catch {} }
          if (!m['1']) codes([{ E: (g.E || []).map(x => [x]) }], m);
          const fs = (g.SC && g.SC.FS) || {}; games.push({ h: g.O1, a: g.O2, s: g.S, l: g.L, sc: [fs.S1 || 0, fs.S2 || 0], m });
        };
        for (let k = 0; k < gs.length; k += 6) await Promise.all(gs.slice(k, k + 6).map(one));
      } catch (e) { liveErr = e.message || String(e); }
      const dm = liveErr && !pre.length ? domScrape() : [];
      if (dm.length) { const lv = /live/i.test(location.pathname); chrome.runtime.sendMessage({ mcx: { v: 1, at: Date.now(), src: location.host + ' (screen, extension)', games: lv ? dm : [], pre: lv ? [] : dm, preAt: Date.now() } }); }
      else if (liveErr && !pre.length) chrome.runtime.sendMessage({ mcx: { v: 1, at: Date.now(), src: location.host, games: [], err: 'live ' + liveErr + (preErr ? ', upcoming ' + preErr : '') } });
      else chrome.runtime.sendMessage({ mcx: { v: 1, at: Date.now(), src: location.host + ' (extension)', games: games.filter(g => Object.keys(g.m).length), pre, preAt } });
    } catch {}
    busy = 0;
  }
  run(); setInterval(run, 30000);
})();
