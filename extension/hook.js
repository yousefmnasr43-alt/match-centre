// Runs inside the 1xBet page itself. Copies the football feed responses the page loads (fetch and XHR)
// and hands them to the extension. Reads only; changes nothing on the page.
(() => {
  if (window.__mcxHook) return; window.__mcxHook = 1;
  const WANT = /\/service-api\/main-l(ine|ive)-feed\/v3\/(games1x2|topgames1x2|gameEvents)\?/i;
  const send = (url, body) => { try { window.postMessage({ __mcxcap: { url: String(url), body, at: Date.now() } }, location.origin); } catch (e) {} };
  const abs = u => { try { return new URL(u, location.href).href; } catch (e) { return ''; } };
  const of = window.fetch;
  window.fetch = function (input, init) {
    const url = abs(input && input.url || input), p = of.apply(this, arguments);
    if (WANT.test(url)) p.then(r => r.clone().json()).then(j => send(url, j)).catch(() => {});
    return p;
  };
  const oo = XMLHttpRequest.prototype.open, os = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (m, u) { this.__mcxu = abs(u); return oo.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () {
    if (WANT.test(this.__mcxu || '')) this.addEventListener('load', () => { try { send(this.__mcxu, this.responseType === 'json' ? this.response : JSON.parse(this.responseText)); } catch (e) {} });
    return os.apply(this, arguments);
  };
})();
