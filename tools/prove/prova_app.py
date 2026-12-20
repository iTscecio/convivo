"""
Prova dell'app vera (dist/) in un browser a misura di telefono, con dati finti.
Le chiamate a Supabase sono intercettate e simulate: si prova il codice vero,
con la stessa struttura e le stesse animazioni, senza toccare il database.

Uso:  npm run build && npx vite preview --port 4174 &   poi   python3 tools/prove/prova_app.py
Screenshot in /tmp/prova-*.png. Esce con errore se un controllo fallisce.
"""
import asyncio, base64, json, re, sys, time, datetime as dt
from urllib.parse import urlparse, parse_qs
from zoneinfo import ZoneInfo
from playwright.async_api import async_playwright

BASE = 'http://localhost:4174'
SB = 'https://sqbaiarkvquqtvpfisqd.supabase.co'
H = '11111111-1111-1111-1111-111111111111'
ME, GI, MA = 'aaaaaaaa-1111-1111-1111-111111111111', 'bbbbbbbb-1111-1111-1111-111111111111', 'cccccccc-1111-1111-1111-111111111111'
TZ = ZoneInfo('Europe/Rome')
TODAY = dt.datetime.now(TZ).date()

def at(days, hour=9):
    d = TODAY + dt.timedelta(days=days)
    return dt.datetime(d.year, d.month, d.day, hour, tzinfo=TZ).astimezone(dt.timezone.utc).isoformat()

HOUSE = {'id': H, 'name': 'Casa Franzoso', 'timezone': 'Europe/Rome', 'currency': 'EUR',
         'settings': {'gamification_enabled': True}, 'created_at': at(-30), 'created_by': ME}
MEMBERS = [
    {'user_id': ME, 'role': 'admin', 'color': '#C4633F', 'is_minor': False, 'joined_at': at(-30)},
    {'user_id': GI, 'role': 'member', 'color': '#2F6F86', 'is_minor': False, 'joined_at': at(-29)},
    {'user_id': MA, 'role': 'member', 'color': '#C8961F', 'is_minor': False, 'joined_at': at(-28)},
]
PROFILES = [
    {'id': ME, 'first_name': 'Alessio', 'last_name': 'Franzoso', 'email': 'a@example.com', 'last_household_id': H},
    {'id': GI, 'first_name': 'Giulia', 'last_name': 'Rossi', 'email': 'g@example.com', 'last_household_id': H},
    {'id': MA, 'first_name': 'Marco', 'last_name': 'Bianchi', 'email': 'm@example.com', 'last_household_id': H},
]
CHORES = {
    'c1': {'name': 'Lavastoviglie', 'icon': 'utensils', 'points': 1},
    'c2': {'name': 'Bagno', 'icon': '🛁', 'points': 3},          # vecchia emoji: deve diventare un'icona
    'c3': {'name': 'Lavatrice', 'icon': 'washing-machine', 'points': 2},
}
def occ(i, c, days, who, status='todo', manual=False):
    return {'id': f'00000000-0000-0000-0000-{i:012d}', 'chore_id': c, 'scheduled_at': at(days), 'status': status,
            'assignee_id': who, 'is_manual_assignment': manual, 'missed_at': None, 'chore': CHORES[c]}
OCCS = [
    occ(1, 'c1', -1, ME, 'skipped'), occ(2, 'c3', -1, None, 'skipped'),
    occ(3, 'c1', 0, ME), occ(4, 'c2', 0, GI), occ(5, 'c3', 0, None),
    occ(6, 'c1', 1, GI), occ(7, 'c2', 2, MA), occ(8, 'c3', 4, None),
] + [occ(20 + i, ('c1', 'c2')[i % 2], 1 + i % 6, (ME, GI, MA)[i % 3]) for i in range(14)]   # pagina più alta dello schermo
CHORE_ROWS = [{'id': k, 'name': v['name'], 'icon': v['icon'], 'points': v['points'], 'starts_at': at(-10),
               'recurrence': {'freq': 'daily', 'interval': 1}, 'assign_mode': 'rotation', 'rotation_period': 'occurrence',
               'rotation_mode': 'round_robin', 'chore_rotation_members': [{'user_id': ME, 'position': 1}, {'user_id': GI, 'position': 2}]}
              for k, v in CHORES.items()]
SWAPS = [{'id': 'swap-1', 'from_user': GI, 'to_user': ME,
          'a': {'id': OCCS[3]['id'], 'scheduled_at': OCCS[3]['scheduled_at'], 'chore': CHORES['c2']},
          'b': {'id': OCCS[2]['id'], 'scheduled_at': OCCS[2]['scheduled_at'], 'chore': CHORES['c1']}}]
CALLS = []

def jwt():
    enc = lambda o: base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
    return enc({'alg': 'HS256', 'typ': 'JWT'}) + '.' + enc({'sub': ME, 'role': 'authenticated', 'exp': int(time.time()) + 7200, 'aud': 'authenticated'}) + '.x'

USER = {'id': ME, 'aud': 'authenticated', 'role': 'authenticated', 'email': 'a@example.com', 'user_metadata': {}, 'app_metadata': {}}
SESSION = {'access_token': jwt(), 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 7200,
           'expires_at': int(time.time()) + 7200, 'user': USER}

def rest(table, method, q, headers):
    single = 'vnd.pgrst.object' in headers.get('accept', '')
    sel = q.get('select', [''])[0]
    if method != 'GET':
        return 200, [] if not single else {}
    if table == 'household_members':
        if 'household' in sel:
            return 200, [{**{k: m[k] for k in ('role', 'color', 'is_minor')}, 'household': HOUSE} for m in MEMBERS if m['user_id'] == ME]
        return 200, MEMBERS
    if table == 'profiles':
        if single: return 200, PROFILES[0]
        return 200, PROFILES
    if table == 'chore_occurrences':
        rows = OCCS
        if 'assignee_id' in q and q['assignee_id'][0] == 'is.null':
            rows = [o for o in rows if o['assignee_id'] is None and o['status'] == 'todo']
        elif 'assignee_id' in q:
            who = q['assignee_id'][0].split('.', 1)[1]
            rows = [o for o in rows if o['assignee_id'] == who and o['status'] == 'todo']
        if 'chore_id' in q:
            cid = q['chore_id'][0].split('.', 1)[1]
            rows = [o for o in rows if o['chore_id'] == cid and o['status'] == 'todo' and o['scheduled_at'] >= at(0, 0)]
            if single: return 200, (rows[0] if rows else None)
            return 200, rows[:1]
        return 200, rows
    if table == 'chores': return 200, CHORE_ROWS
    if table == 'chore_swaps': return 200, SWAPS
    if table == 'push_prefs': return 200, None if single else []
    if table == 'notifications': return 200, []
    if table == 'household_invites':
        return 200, [{'id': 'inv-1', 'role': 'member', 'email': None, 'expires_at': at(5), 'accepted_at': at(-1), 'revoked_at': None,
                      'created_at': at(-2), 'uses': 2}]
    return 200, [] if not single else None

def rpc(name, body):
    CALLS.append(name)
    if name == 'get_dashboard_summary': return {'chores_week_done': 4, 'bills_unpaid_amount': 0, 'deadlines_7d': 1}
    if name == 'get_chore_streaks': return [{'user_id': ME, 'current': 3, 'best': 5, 'total': 12, 'badges': ['turni_1', 'turni_10', 'serie_3']}]
    if name == 'create_invite': return [{'invite_id': 'inv-2', 'token': 'abc', 'expires_at': at(7)}]
    if name == 'get_chore_stats': return {'people': [{'user_id': ME, 'done': 4, 'missed': 1, 'points': 6}], 'neglected': []}
    return None

async def handle(route):
    req = route.request
    u = urlparse(req.url)
    q = parse_qs(u.query)
    hdr = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': 'content-range',
           'content-type': 'application/json', 'content-range': '0-0/0'}
    if req.method == 'OPTIONS':
        return await route.fulfill(status=204, headers=hdr)
    if u.path.startswith('/auth/v1/'):
        return await route.fulfill(status=200, headers=hdr, body=json.dumps(USER if 'user' in u.path else SESSION))
    if u.path.startswith('/rest/v1/rpc/'):
        body = req.post_data_json if req.post_data else {}
        return await route.fulfill(status=200, headers=hdr, body=json.dumps(rpc(u.path.rsplit('/', 1)[1], body)))
    if u.path.startswith('/rest/v1/'):
        if req.method != 'GET': CALLS.append(f'{req.method} {u.path.rsplit("/", 1)[1]}')
        st, data = rest(u.path.rsplit('/', 1)[1], req.method, q, {k.lower(): v for k, v in req.headers.items()})
        return await route.fulfill(status=st, headers=hdr, body=json.dumps(data))
    if u.path.startswith('/functions/v1/'):
        CALLS.append('function ' + u.path)
        return await route.fulfill(status=200, headers=hdr, body='{"sent":1}')
    return await route.fulfill(status=200, headers=hdr, body='[]')

FAIL = []
def check(cond, msg):
    print(('ok    ' if cond else 'FALLITO ') + msg)
    if not cond: FAIL.append(msg)

async def in_view(pg, selector):
    """Il pannello è davvero sullo schermo (non fuori vista)?"""
    return await pg.evaluate("""(sel) => { const el = document.querySelector(sel); if (!el) return false;
      const r = el.getBoundingClientRect(); return r.top >= -1 && r.bottom <= innerHeight + 1 && r.height > 50 }""", selector)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True,
                                  locale='it-IT', timezone_id='Europe/Rome', service_workers='block')
        await ctx.route(SB + '/**', handle)
        await ctx.route(re.compile(r'https://fonts\.(googleapis|gstatic)\.com/.*'), lambda r: r.fulfill(status=200, body=''))
        await ctx.add_init_script(f"""localStorage.setItem('sb-sqbaiarkvquqtvpfisqd-auth-token', {json.dumps(json.dumps(SESSION))});
          localStorage.setItem('convivo.casa', 'Casa Franzoso'); localStorage.setItem('convivo.novita.viste', '99.0.0');""")
        pg = await ctx.new_page()
        errors = []
        pg.on('pageerror', lambda e: errors.append(str(e)))

        # --- Home ---
        await pg.goto(BASE + '/'); await pg.wait_for_timeout(3600)   # ingresso + caricamento
        await pg.screenshot(path='/tmp/prova-home.png')
        chip = await pg.query_selector('button:has-text("Casa Franzoso")')
        check(chip is not None, 'home: bottone con il nome della casa')
        if chip:
            txt = await chip.evaluate('e => { const s = e.querySelector("span.truncate"); return s.scrollWidth <= s.clientWidth + 1 }')
            check(txt, '#004 nome della casa intero (non troncato)')

        # --- Turni ---
        await pg.goto(BASE + '/turni'); await pg.wait_for_timeout(3600)
        await pg.screenshot(path='/tmp/prova-turni.png', full_page=True)
        check(await pg.query_selector('text=Scambi') is not None, 'turni: richiesta di scambio in arrivo visibile')
        # dall'inizio della pagina (più alta dello schermo) apri il pannello di un turno: deve stare sullo schermo
        check(await pg.evaluate('document.documentElement.scrollHeight > innerHeight * 1.5'), 'turni: pagina più alta dello schermo (prova significativa)')
        await pg.evaluate('window.scrollTo(0, 0)')
        await pg.click('button:has-text("Sposta") >> nth=0'); await pg.wait_for_timeout(500)
        check(await in_view(pg, '[role=dialog]'), '#003 Sposta: il pannello si apre sullo schermo')
        y_before = await pg.evaluate('document.body.getBoundingClientRect().top')
        await pg.mouse.wheel(0, 800); await pg.wait_for_timeout(300)
        check(await pg.evaluate('document.body.getBoundingClientRect().top') == y_before, 'con il pannello aperto lo schermo sotto resta fermo')
        await pg.screenshot(path='/tmp/prova-sposta.png')
        await pg.click('[role=dialog] [aria-label="Chiudi"]'); await pg.wait_for_timeout(300)
        check(await pg.query_selector('[role=dialog]') is None, 'pannello chiuso')

        # Estrai
        await pg.click('button:has-text("Estrai") >> nth=0'); await pg.wait_for_timeout(500)
        check(await in_view(pg, '[aria-label="Estrai"]'), '#003 Estrai: il pannello si apre sullo schermo')
        await pg.click('[aria-label="Estrai"] >> text=Lavastoviglie'); await pg.wait_for_timeout(600)
        await pg.screenshot(path='/tmp/prova-estrai.png')
        await pg.click('[aria-label="Estrai"] button:has-text("Estrai") >> nth=-1'); await pg.wait_for_timeout(6000)
        check(await pg.query_selector('[aria-label="Estrai"] >> text=Tocca a') is not None, 'Estrai: estrazione finita con Tocca a…')
        check(any(c.startswith('PATCH chore_occurrences') for c in CALLS), 'Estrai: il turno viene assegnato all\'estratto')
        await pg.screenshot(path='/tmp/prova-estratto.png')
        await pg.click('[aria-label="Estrai"] button:has-text("Chiudi")'); await pg.wait_for_timeout(300)

        # Proponi scambio dal pannello di un mio turno
        await pg.click('button:has-text("Lavastoviglie") >> nth=1'); await pg.wait_for_timeout(500)
        has_swap = await pg.query_selector('[role=dialog] button:has-text("Proponi scambio")')
        check(has_swap is not None, 'scambio: tasto Proponi scambio sul mio turno')
        if has_swap:
            await has_swap.click(); await pg.wait_for_timeout(500)
            check(await in_view(pg, '[aria-label="Proponi scambio"]'), 'scambio: pannello sullo schermo')
            await pg.click('[aria-label="Proponi scambio"] button:has-text("Giulia")'); await pg.wait_for_timeout(600)
            await pg.screenshot(path='/tmp/prova-scambio.png')
            await pg.click('[aria-label="Proponi scambio"] button:has-text("Invia richiesta")'); await pg.wait_for_timeout(600)
            check('propose_swap' in CALLS, 'scambio: richiesta inviata')
        # rispondi alla richiesta in arrivo
        await pg.click('button:has-text("Accetta")'); await pg.wait_for_timeout(500)
        check('respond_swap' in CALLS, 'scambio: risposta inviata')

        # Faccende: icone e modulo
        await pg.goto(BASE + '/turni?scheda=faccende'); await pg.wait_for_timeout(3600)
        emoji_left = await pg.evaluate("document.body.innerText.includes('🛁')")
        check(not emoji_left, 'icone: la vecchia emoji diventa un\'icona disegnata')
        await pg.screenshot(path='/tmp/prova-faccende.png')
        await pg.click('text=Bagno'); await pg.wait_for_timeout(800)
        await pg.screenshot(path='/tmp/prova-modulo.png', full_page=True)
        check(await pg.query_selector('button[aria-label="Lavatrice"]') is not None, 'icone: scelta divisa per stanza')
        check(await pg.get_attribute('button[aria-label="Vasca"]', 'aria-pressed') == 'true', 'icone: nel modulo la vecchia emoji è già selezionata come icona')
        check(await pg.query_selector('button[aria-label="Trascina Alessio"]') is not None, 'ordine del giro: maniglia per trascinare')

        # Statistiche
        await pg.goto(BASE + '/turni?scheda=statistiche'); await pg.wait_for_timeout(3600)
        await pg.screenshot(path='/tmp/prova-statistiche.png')
        check(await pg.query_selector('text=Serie e traguardi') is not None, 'statistiche: serie e traguardi')

        # Impostazioni › Notifiche
        await pg.goto(BASE + '/impostazioni/notifiche'); await pg.wait_for_timeout(3600)
        await pg.screenshot(path='/tmp/prova-notifiche.png', full_page=True)
        check(await pg.query_selector('text=Mattina') is not None, 'notifiche: pagina con i promemoria')
        await pg.click('[aria-label="Promemoria di sera"]'); await pg.wait_for_timeout(400)
        check(any(c.startswith('POST push_prefs') for c in CALLS), 'notifiche: le scelte si salvano')

        # Membri e inviti: link per più persone
        await pg.goto(BASE + '/impostazioni/membri'); await pg.wait_for_timeout(3600)
        await pg.screenshot(path='/tmp/prova-membri.png', full_page=True)
        check(await pg.query_selector('text=2 persone entrate') is not None, 'inviti: il link mostra quante persone sono entrate')
        await pg.click('button:has-text("Crea link di invito")'); await pg.wait_for_timeout(600)
        check('create_invite' in CALLS, 'inviti: si crea un link')
        check(await pg.query_selector('text=Un link per tutte le persone') is not None, 'inviti: il testo dice che vale per più persone')

        check(not errors, 'nessun errore JavaScript' + ('' if not errors else ': ' + '; '.join(errors[:3])))
        await b.close()
    print('\n' + ('TUTTE LE PROVE SUPERATE' if not FAIL else f'{len(FAIL)} PROVE FALLITE'))
    sys.exit(1 if FAIL else 0)

asyncio.run(main())
