"""Pull 1xBet's public pre-match prices for Yousef's competitions into xbet.json.

Runs in GitHub Actions: 1xBet's feed sends no CORS headers, so the page can't read it directly.
Approved by Yousef on 20 Dec 2026. No login, no account access.
"""
import json, re, sys, time, urllib.request

B = 'https://1xbet.com/service-api/LineFeed/'
Q = '&lng=en&country=1'
UA = 'Mozilla/5.0 (compatible; match-centre-odds/1.0)'

WANT = [r'^England\. Premier League$', r'^England\. FA Cup', r'^England\. (EFL|League) Cup', r'^Spain\. La Liga$', r'^Spain\. (Copa del Rey|Cup|Super ?Cup)',
        r'^Italy\. Serie A$', r'^Italy\. (Coppa Italia|Cup|Super ?Cup)', r'^Germany\. Bundesliga$', r'^Germany\. (DFB|Cup|Super ?Cup)',
        r'^France\. Ligue 1$', r'^France\. (Coupe de France|Cup|Super ?Cup)', r'^UEFA Champions League$', r'^UEFA Europa League$',
        r'^UEFA (Europa )?Conference League$', r'^Saudi Arabia\. (Saudi Professional League|King Cup|Super Cup)', r'^CAF Champions League$',
        r'^CAF Confederation Cup$', r'^UEFA Nations League$', r'World Cup', r'Africa Cup of Nations', r'^AFC Asian Cup', r'National Teams', r'^AFC Champions League']
SKIP = re.compile(r'Alternative|Statistics|Team vs Player|Women|U1\d|U2\d|Special|Corners|Cards|Bookings|Fantasy|Esports|eSports|Outright|Winner', re.I)


def get(path):
    req = urllib.request.Request(B + path + Q, headers={'User-Agent': UA})
    with urllib.request.urlopen(req, timeout=25) as r:
        return json.load(r).get('Value')


def codes(ge, prefix=''):
    """1xBet event types -> the app's market codes."""
    out = {}

    def put(k, c):
        if c and c > 1.0:
            out[prefix + k] = round(c, 3)
    f = lambda x: '%g' % x
    for g in ge or []:
        for col in g.get('E', []):
            for e in col:
                t, p, c = e.get('T'), e.get('P'), e.get('C')
                v = 0 if p is None else p
                if t in (1, 2, 3): put({1: '1', 2: 'X', 3: '2'}[t], c)
                elif t in (4, 5, 6): put({4: '1X', 5: '12', 6: 'X2'}[t], c)
                elif t == 180: put('BTTS-Y', c)
                elif t == 181: put('BTTS-N', c)
                elif t in (9, 3827): put('O' + f(v), c)
                elif t in (10, 3828): put('U' + f(v), c)
                elif t in (7, 3829):
                    put('AH1:' + f(v), c)
                    if v == 0: put('DNB1', c)
                elif t in (8, 3830):
                    put('AH2:' + f(v), c)
                    if v == 0: put('DNB2', c)
                elif t == 11: put('HO:' + f(v), c)
                elif t == 12: put('HU:' + f(v), c)
                elif t == 13: put('AO:' + f(v), c)
                elif t == 14: put('AU:' + f(v), c)
                elif t == 731:
                    i = int(v); j = round((v - i) * 1000)
                    put('CS:%d-%d' % (i, j), c)
    return out


def game_odds(g):
    try:
        d = get('GetGameZip?id=%d&isSubGames=true&GroupEvents=true&countevents=500&grMode=4&partner=1&topGroups=' % g['I'])
        m = codes(d.get('GE'))
        if g.get('S', 0) < time.time() + 30 * 3600:
            for sg in d.get('SG') or []:
                if sg.get('PN') == '1st half':
                    try:
                        m.update(codes((get('GetGameZip?id=%d&isSubGames=true&GroupEvents=true&countevents=200&grMode=4&partner=1&topGroups=' % sg['I']) or {}).get('GE'), '1H:'))
                    except Exception:
                        pass
        return m
    except Exception as e:
        print('game fail', g.get('I'), e, file=sys.stderr)
        return codes([{'E': [[x] for x in g.get('E', [])]}])


def main(hours=54):
    from concurrent.futures import ThreadPoolExecutor
    t0 = time.time()
    champs = [c for c in get('GetChampsZip?sport=1') or [] if any(re.search(w, c.get('L') or '') for w in WANT) and not SKIP.search(c.get('L') or '')]
    print(len(champs), 'competitions', [c.get('L') for c in champs])
    import subprocess
    u = B + 'Get1x2_VZip?sports=1&champs=%d&count=50&mode=4&getEmpty=true' % champs[0]['LI'] + Q
    for name, hdr in (('urllib default', {}), ('app UA', {'User-Agent': UA})):
        try:
            with urllib.request.urlopen(urllib.request.Request(u, headers=hdr), timeout=20) as r: print('check', name, r.status)
        except Exception as e: print('check', name, e)
    print('check curl default', subprocess.run(['curl', '-s', '-o', '/dev/null', '-w', '%{http_code}', u], capture_output=True, text=True).stdout)
    now, todo = time.time(), []
    def lst(c):
        try:
            return [(c, g) for g in get('Get1x2_VZip?sports=1&champs=%d&count=50&mode=4&getEmpty=true' % c['LI']) or []]
        except Exception as e:
            print('champ fail', c.get('L'), e, file=sys.stderr)
            return []
    with ThreadPoolExecutor(6) as ex:
        for part in ex.map(lst, champs):
            todo += [(c, g) for c, g in part if g.get('O1') and g.get('O2') and now - 3 * 3600 < g.get('S', 0) < now + hours * 3600]
        print(len(todo), 'games', round(time.time() - t0), 's')
        res = list(ex.map(lambda cg: game_odds(cg[1]), todo))
    games = [{'id': g['I'], 'home': g['O1'], 'away': g['O2'], 'start': g['S'], 'champ': c.get('L'), 'm': m} for (c, g), m in zip(todo, res) if m]
    print('done', round(time.time() - t0), 's')
    return {'updated': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'source': '1xBet pre-match line', 'games': games}


if __name__ == '__main__':
    out = main()
    json.dump(out, open(sys.argv[1] if len(sys.argv) > 1 else 'xbet.json', 'w'), separators=(',', ':'))
    print(len(out['games']), 'games')
