import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';

const chrome = process.env.EA_BROWSER_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const built = resolve('dist/index.html');
const slug = '24369069-5868-49fd-b04c-3709fa3b5a81';
const user = { slug: 'f4c0dc18-3893-4a91-b468-e88c408aa2e6', name: 'Cliente dimostrativo per collaudo interfaccia e distribuzione di prova', email: 'cliente@example.test', sender_type: 'business', business_type: 'Negozio', portal_preferences: {theme:'light',notification_sound:false}, notify_orders: true, notify_messages: true };
const order = {
  slug, reference: 'EA-EXPRESS-2026-TEST-0123456789', version: 1, store_name: user.name,
  recipient_name: 'Destinatario dimostrativo per collaudo interfaccia', recipient_phone: '3331234567',
  pickup_address: 'Via di Prova del Collaudo Interfaccia', pickup_street_number: '123', pickup_postal_code: '80100', pickup_city: 'Napoli',
  delivery_address: 'Via Dimostrativa della Distribuzione di Prova', delivery_street_number: '123', delivery_postal_code: '81100', delivery_city: 'Caserta', delivery_province: 'Caserta', delivery_region: 'Campania',
  pickup_date: '2026-10-24', pickup_from: '09:00', pickup_to: '12:00', sender_type: 'business', shipping_type: 'regional',
  status: 'out_for_delivery', status_label: 'In consegna', rider: { name: 'Rider di prova per collaudo interfaccia' }, package_type: 'standard',
  parcel_count: 1, parcel_value_cents: 12500, price_cents: 500, total_cents: 13000, category: 'custom', content_description: 'Ricambi per elettrodomestici',
  can_edit: true, can_cancel: true, pricing_version: 1, price_state: 'agreed', price_tone: 'green', price_label: 'Prezzo accettato', quoted_price_cents: 500,
  events: [{ slug: 'a43d49ec-2e68-47d2-8a21-5db751cfabff', label: 'Spedizione in consegna', created_at: '2026-10-23T12:00:00Z', message: 'Segnalazione operativa registrata.' }],
};
const meta = { current_page: 1, last_page: 2, total: 25 };
const pending = { slug, subject: 'Pagamento consegne e servizi del mese di ottobre', description: 'Saldo concordato con il negozio per le consegne completate.', amount_cents: 12550, settled_cents: 5000, remaining_cents: 7550, state: 'open', status_label: 'Parzialmente saldato', direction: 'incoming', direction_label: 'Devi pagare EA-Express', occurred_on: '2026-10-01', due_on: '2026-10-31', settlements: [{ slug, amount_cents: 5000, created_at: '2026-10-22T11:00:00Z', updated_at: '2026-10-22T11:00:00Z' }] };
const statistics = {
  from: '2026-10-01', to: '2026-10-23', previous_from: '2026-09-08', previous_to: '2026-09-30',
  gross_cents: 125000, delivered_spend_cents: 5000, net_cents: 120000, missing_prices: 0, missing_values: 0,
  total: 25, delivered: 10, in_progress: 13, cancelled: 2, completion_percent: 40, regional_count: 20, external_count: 5,
  changes: { gross_cents: 10, delivered_spend_cents: 5, net_cents: 8, total: 20, delivered: 15, in_progress: null, cancelled: 0 },
  chart_summaries: {}, comparison_note: 'Confronto con i mesi precedenti.',
  trend: [{ date: '2026-10-01', shipments: 10, delivered: 5, net_cents: 50000 }, { date: '2026-10-23', shipments: 15, delivered: 5, net_cents: 70000 }],
  months: [{ month: '2026-09', shipments: 20 }, { month: '2026-10', shipments: 25 }],
};

test('Portale clienti: pagine, touch, modali e accessibilità alle larghezze richieste', { skip: !existsSync(chrome) || !existsSync(built), timeout: 300000 }, async t => {
  const scenario = (name, callback) => t.test(name, {skip: Boolean(process.env.EA_PORTAL_TEST_FILTER) && !new RegExp(process.env.EA_PORTAL_TEST_FILTER).test(name)}, callback);
  const temporary = mkdtempSync(join(tmpdir(), 'ea-portal-ui-'));
  let browser, socket, authenticated = true, otpPending = false, errorMode = false, emptyMode = false, loadingMode = false, dashboardEmpty = false, feedItems = [];
  const writes = [];
  let savedAddress = null, confirmationStatus = 0, failAddressSave = false;
  let ratesPaginationMode = false, registrationError = false, contentError = false, bookingNow = null;
  let resourceStatus = 0, inactiveZone = false, statisticsError = false, priceState = 'agreed';
  let failedReads = 0, failReads = 0, staleAsset = null, staleAssetServed = 0, productionCsp = false;
  let shipmentDocumentRequests = 0;
  const rateRequests = [];
  const orderRequests = [];
  const conversationRequests = [];
  const listRequests = [];
  let closedThread = false;
  const statisticsRequests = [];
  const pendingRequests = [];
  const policyMessage = 'Il testo inserito contiene termini non consentiti. Modifica il contenuto per continuare.';
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const path = url.pathname.replace('/api/v1/customer', '');
    if (url.pathname.startsWith('/api/')) {
      response.setHeader('Content-Type', 'application/json');
      const json = body => response.end(JSON.stringify(body));
      if (path === '/text-policy') { json({version:1,terms:['cocaina','hashish','fuck','cazzo'],substitutions:{0:'o',1:'i',3:'e',4:'a',5:'s',7:'t','@':'a','$':'s'},message:policyMessage}); return; }
      if (path === '/auth/me') { response.statusCode = authenticated ? 200 : 401; json(authenticated ? { user } : {}); return; }
      if (path === '/auth/otp' && request.method === 'GET') { json({ pending: otpPending, email: otpPending ? 'c•••@example.test' : null }); return; }
      if (path === '/privacy') { json({version:'2026-10-28',reviewed:false,controller:{name:null,address:null,email:null},same_site:'lax',secure:false,cookies:[{name:'ea_express_customer_session',purpose:'Accesso autenticato al portale clienti',minutes:120,http_only:true,session_only:false},{name:'XSRF-TOKEN',purpose:'Protezione delle richieste da CSRF',minutes:120,http_only:false,session_only:false}]}); return; }
      if (path === '/csrf') { json({ csrf_token: 'test-token' }); return; }
      if (path === '/platform') { json({ beta: true, terms_version: '2026-11-12', privacy_version: '2026-10-28', terms: [{ title: 'Servizio sperimentale', body: 'Prova gratuita.' }, { title: 'Nessun pagamento tramite l’app', body: 'Tariffe indicative.' }] }); return; }
      if (request.method !== 'GET') {
        let body = ''; request.on('data', chunk => body += chunk);
        request.on('end', () => {
          const data = body ? JSON.parse(body) : {};
          writes.push({ path, data });
          if (path === '/password') {
            if (data.current_password !== 'password') {
              response.statusCode = 422;
              json({errors: {current_password: ['La password attuale non è corretta.']}});
            } else {
              authenticated = false;
              json({message: 'Password aggiornata. Accedi nuovamente.', csrf_token: 'rotated-token'});
            }
            return;
          }
          if (path === '/auth/login') { otpPending = true; response.statusCode = 202; json({ otp_required: true, email: 'c•••@example.test', message: 'Ti abbiamo inviato via email un codice di verifica.', retry_after: null, csrf_token: 'test-token' }); return; }
          if (path === '/auth/password/forgot') { response.statusCode = 202; json({ message: 'Se l’indirizzo è associato a un account, riceverai un’email con il link per reimpostare la password. Il link vale 15 minuti.' }); return; }
          if (path === '/auth/password/reset') {
            if (data.token !== 'valid-token') { response.statusCode = 422; json({ errors: { email: ['Il link non è valido o è scaduto. Richiedi un nuovo link di ripristino.'] } }); }
            else { json({ message: 'Password reimpostata. Accedi con la nuova password.' }); }
            return;
          }
          if (path === '/auth/otp/send') { json({ message: 'Nuovo codice inviato via email.' }); return; }
          if (path === '/auth/otp/verify') {
            if (!otpPending || data.code !== '123456') { response.statusCode = 422; json({ errors: { code: ['Codice non corretto. Dopo cinque errori devi richiederne uno nuovo.'] } }); }
            else { otpPending = false; authenticated = true; json({ user, csrf_token: 'rotated-token' }); }
            return;
          }
          if (path === '/auth/register') {
            if (registrationError) { response.statusCode = 422; json({errors:{business_type:[policyMessage]}}); }
            else { authenticated = true; json({user}); }
            return;
          }
          if (path.endsWith('/checkout') && contentError) { response.statusCode = 422; json({errors:{content_description:[policyMessage]}}); return; }
          if (path.endsWith('/checkout')) { json({data: {...data, sender_type: user.sender_type}, quote: {available: true, price_cents: 500, reason: 'Tariffa del listino verificata.', delivery_time: 'Entro due giorni lavorativi'}, parcel_value_cents: 12500, shipping_price_cents: 500, total_cents: 13000, checkout_token: crypto.randomUUID()}); return; }
          if (path === '/orders' && confirmationStatus) { response.statusCode = confirmationStatus; json({errors: confirmationStatus === 422 ? {pickup_date: ['La data non è più disponibile.']} : {}}); return; }
          if (path === '/display-preferences') { user.portal_preferences = {...user.portal_preferences,...data}; json({data:user.portal_preferences}); return; }
          if (path === '/sender-address') {
            if (failAddressSave) {response.statusCode=409; json({});return;}
            savedAddress = request.method === 'DELETE' ? null : {...data, version: (savedAddress?.version || 0) + 1};
            json({data: savedAddress}); return;
          }
          json({ message: 'Operazione registrata.', data: order });
        }); return;
      }
      if (errorMode && path === '/orders') { response.statusCode = 500; json({}); return; }
      if (resourceStatus && /^\/(orders|pending)\//.test(path)) { response.statusCode = resourceStatus; json({}); return; }
      if (path === '/notifications/feed') { json({ unread: feedItems.length, items: feedItems }); return; }
      if (path === '/dashboard' && dashboardEmpty) { json({ metrics: { active: 0, pickups: 0, delivered: 0, attention: 0, unread: 0 }, live_order: null, recent: [], next_pickups: [] }); return; }
      if (path === '/dashboard') { json({ metrics: { active: 13, pickups: 5, delivered: 10, attention: 1, unread: 2 }, live_order: order, recent: [order, { ...order, slug: user.slug }], next_pickups: [order] }); return; }
      if (path === '/orders') {
        const search=url.searchParams.get('q') || '';
        orderRequests.push(search);
        listRequests.push(Object.fromEntries(url.searchParams));
        const first = search ? {...order,store_name:`Risultato ${search}`} : order;
        const body = { data: emptyMode ? [] : [first, { ...first, slug: user.slug }], meta };
        const delay=search==='Lento'?700:loadingMode?400:0;
        delay ? setTimeout(() => json(body), delay) : json(body); return;
      }
      if (path === '/conversations') {
        conversationRequests.push(Object.fromEntries(url.searchParams));
        const last_message = { body: 'Il percorso è rallentato. Ti aggiorno appena arrivo alla destinazione concordata.', sender: 'team', created_at: '2026-10-23T12:00:00Z' };
        json({ data: emptyMode ? [] : [{ ...order, messages_count: 3, unread_messages_count: 1, messages_closed: false, last_message }, { ...order, slug: user.slug, status: 'delivered', status_label: 'Consegnato', messages_count: 2, unread_messages_count: 0, messages_closed: true, last_message: { ...last_message, sender: 'customer', body: 'Grazie, tutto ricevuto.' } }], meta }); return;
      }
      if (path.endsWith('/messages')) { json({ data: emptyMode ? [] : [{ slug, body: 'Il percorso è rallentato. Ti aggiorno appena arrivo alla destinazione concordata.', sender: 'team', created_at: '2026-10-23T12:00:00Z', delivered_at: null, read_at: null }], meta: { ...meta, closed: closedThread } }); return; }
      if (path === '/orders/labels') {
        if (url.searchParams.get('preview') === '1') { const day = emptyMode ? [] : [slug, user.slug].map((id, index) => ({ slug: id, reference: `EA-GIORNATA-${index + 1}-CON-RIFERIMENTO-LUNGO`, store_name: 'Bottega Partenopea', pickup: 'Via Roma 15, Napoli', recipient_name: index ? 'Lucia Bianchi' : 'Mario Rossi', delivery: 'Via Milano 20, Giugliano in Campania', parcel_count: 1, pickup_from: '09:00', pickup_to: '12:00' })); json({count: day.length, day: url.searchParams.get('day'), orders: [...day, ...day]}); return; }
        json({ data: emptyMode ? [] : url.searchParams.get('scope') === 'filtered' ? [order, {...order, slug: user.slug}] : url.searchParams.getAll('ids[]').map(id => ({...order, slug:id})) }); return;
      }
      if (path.startsWith('/orders/')) { json({ data: {...order, ...(closedThread ? { status: 'delivered', status_label: 'Consegnato', messages_closed: true, messages_count: 2 } : {}), price_state: priceState === 'confirming' ? 'agreed' : priceState, price_tone: {agreed:'green',rejected:'danger',awaiting_customer:'blue',confirming:'warning'}[priceState], price_label: {agreed:'Prezzo accettato',rejected:'Proposta rifiutata',awaiting_customer:'Nuova proposta',confirming:'Da confermare'}[priceState], agreed_price_cents: priceState === 'agreed' ? 500 : null} }); return; }
      if (path === '/statistics') { statisticsRequests.push(Object.fromEntries(url.searchParams)); if (statisticsError) {response.statusCode=422;json({errors:{to:['Il periodo selezionato non è valido.']}});return;} json(statistics); return; }
      if (path === '/pending') {
        pendingRequests.push(Object.fromEntries(url.searchParams));
        const page = Number(url.searchParams.get('page') || 1);
        const account = {...pending, subject: `${pending.subject} · ${url.searchParams.get('view') || 'open'} · pagina ${page}`};
        json({ data: emptyMode ? [] : [account,{...account,slug:user.slug}], totals: { incoming: 7550, outgoing: 0 }, meta: {...meta,current_page:page} }); return;
      }
      if (path.startsWith('/pending/')) { json({ data: pending }); return; }
      if (path === '/rates') { rateRequests.push(Object.fromEntries(url.searchParams)); const page = Number(url.searchParams.get('page') || 1); const rate = { slug, city: `Caserta e provincia · pagina ${page}`, area: 'Campania', zone: 'Centro storico e periferia', postal_codes: ['81100', '81020'], price_cents: 500, shipping_type: 'regional', delivery_time: 'Entro due giorni lavorativi' }; json({ areas: ['Campania'], rates: { ...meta, current_page:page, data: emptyMode ? [] : ratesPaginationMode ? Array.from({length:18},(_,i)=>({...rate,slug:`${slug}-${i}`})) : [rate] } }); return; }
      if (path === '/rates/quote') {
        const city = url.searchParams.get('city');
        const codes = { Torino: ['10121', '10128'], Milano: ['20121', '20122'] }[city];
        if (url.searchParams.get('shipping_type') === 'external' && Array.isArray(codes)) {
          const postal = url.searchParams.get('postal_code');
          json(codes.includes(postal)
            ? { available: true, territory_valid: true, postal_code: postal, price_cents: 700 }
            : { available: false, territory_valid: false, postal_code_options: codes, reason: 'Scegli il CAP della via di consegna.' });
          return;
        }
        const recognized = url.searchParams.get('city') === 'Caserta';
        json(inactiveZone && recognized ? {available:false,availability_status:'inactive',price_cents:null,reason:'Al momento questa zona non è attiva per le consegne, ma sarà presto disponibile.'} : {available:recognized,price_cents:recognized?500:null,reason:recognized?'Tariffa verificata.':'Completa la destinazione.'}); return;
      }
      if (path === '/notifications') { json({ data: emptyMode ? [] : [{ order_slug: slug, customer_name: user.name, reference: order.reference, total: 3, unread: 1, latest_at: '2026-10-23T12:00:00Z', urgency: 'urgent' }, { order_slug: user.slug, customer_name: user.name, reference: 'EA-STANDARD-01', total: 1, unread: 0, latest_at: '2026-10-22T12:00:00Z', urgency: 'standard' }, { order_slug: '0f4c0dc1-3893-4a91-b468-e88c408aa2e7', customer_name: user.name, reference: 'EA-SENZA-DATO', total: 1, unread: 0, latest_at: '2026-10-21T12:00:00Z' }], meta }); return; }
      if (path.startsWith('/notifications/orders/')) { json({ data: [
        { id: '514f7189-32ed-475f-937b-50e06c331bb7', title: 'Aggiornamento del rider per la spedizione in consegna al destinatario', is_message: false, created_at: '2026-10-23T12:00:00Z', read_at: null, order_slug: slug },
        { id: '467de175-a71a-453d-989e-aab3da0a1c74', title: 'Nuovo messaggio dal team sulla tua spedizione', is_message: true, created_at: '2026-10-23T11:00:00Z', read_at: '2026-10-23T11:30:00Z', order_slug: slug },
        { id: '17d37f24-5b9a-4cc3-afcc-97df66731bb5', title: 'Spedizione affidata al rider e pronta per la consegna', is_message: false, created_at: '2026-10-23T10:00:00Z', read_at: '2026-10-23T10:30:00Z', order_slug: slug },
      ], meta: { ...meta, current_page: Number(url.searchParams.get('page') || 1) } }); return; }
      if (path === '/booking-rules') { const now = new Date(bookingNow || Date.now()); json({ server_now: now.toISOString(), timezone:'Europe/Rome', lead_minutes:1, minimum_pickup:new Date(Math.ceil((now.getTime()+60000)/60000)*60000).toISOString() }); return; }
      if (path === '/sender-address') { json({ data: savedAddress }); return; }
      json({ enabled: false, data: [] }); return;
    }
    // File della versione precedente non più presente sul server dopo un aggiornamento del portale.
    if (staleAsset && staleAsset.test(url.pathname)) { staleAsset = null; staleAssetServed++; response.statusCode = 404; response.end('Not found'); return; }
    const file = resolve('dist', `.${url.pathname}`);
    if (file.startsWith(resolve('dist') + '/') && existsSync(file) && extname(file)) {
      response.setHeader('Content-Type', ({ '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml' })[extname(file)] || 'application/octet-stream');
      response.end(readFileSync(file)); return;
    }
    // Stessa Content-Security-Policy del portale in produzione (nginx): immagini solo da 'self' e data:.
    if (productionCsp) response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'");
    if (url.pathname === `/shipments/${slug}` && request.headers['sec-fetch-dest'] === 'document') shipmentDocumentRequests++;
    response.setHeader('Content-Type', 'text/html'); response.end(readFileSync(built));
  });
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', `--user-data-dir=${join(temporary, 'chrome')}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
    const endpoint = await new Promise((resolve, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(new Error(`Chrome did not start within 60 seconds: ${output.slice(-1000)}`)), 60000);
      browser.stderr.on('data', chunk => { output += chunk; const match = output.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (match) { clearTimeout(timer); resolve(match[1]); } });
      browser.once('exit', code => { clearTimeout(timer); reject(new Error(`Chrome ${code}: ${output.slice(-1000)}`)); });
    });
    const pages = await (await fetch(`http://127.0.0.1:${new URL(endpoint).port}/json/list`)).json();
    socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
    await new Promise(resolve => socket.addEventListener('open', resolve, { once: true }));
    let sequence = 0; const pending = new Map();
    const browserErrors = [];
    // Errore di rete reale lato browser (connessione chiusa prima della risposta), senza ripetizioni automatiche di Chrome.
    socket.addEventListener('message', ({ data }) => {
      const event = JSON.parse(data);
      if (event.method !== 'Fetch.requestPaused') return;
      const detail = /\/api\/v1\/customer\/orders\/[0-9a-f-]{36}$/.test(new URL(event.params.request.url).pathname) && event.params.request.method === 'GET';
      if (detail && failReads > 0) { failReads--; failedReads++; socket.send(JSON.stringify({ id: 900000 + failedReads, method: 'Fetch.failRequest', params: { requestId: event.params.requestId, errorReason: 'ConnectionReset' } })); return; }
      socket.send(JSON.stringify({ id: 800000 + Math.floor(Math.random() * 99999), method: 'Fetch.continueRequest', params: { requestId: event.params.requestId } }));
    });
    socket.addEventListener('message', ({ data }) => { const result = JSON.parse(data); if (result.method === 'Runtime.exceptionThrown') browserErrors.push(result.params.exceptionDetails.exception?.description || result.params.exceptionDetails.text); if (!pending.has(result.id)) return; const waiter = pending.get(result.id); pending.delete(result.id); result.error ? waiter.reject(new Error(result.error.message)) : waiter.resolve(result.result); });
    const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++sequence; const timer = setTimeout(() => reject(new Error(`Timeout ${method}`)), 15000); pending.set(id, { resolve: result => { clearTimeout(timer); resolve(result); }, reject: error => { clearTimeout(timer); reject(error); } }); socket.send(JSON.stringify({ id, method, params })); });
    await send('Runtime.enable');
    await send('Emulation.setFocusEmulationEnabled', { enabled: true });
    const evaluate = async expression => { const result = await send('Runtime.evaluate', { expression: `(() => { ${expression} })()`, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text); return result.result.value; };
    const waitFor = async (expression, { duringReload = false } = {}) => {
      for (let index = 0; index < 100; index++) {
        try {
          if (await evaluate(`return Boolean(${expression});`)) return;
        } catch (error) {
          if (!duringReload || !/Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id/.test(error.message)) throw error;
        }
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      throw new Error(`Not ready: ${expression}`);
    };
    const navigate = async path => { await evaluate('window.__previous = true;'); await send('Page.navigate', { url: origin + path }); await waitFor('!window.__previous && document.readyState === "complete" && !document.querySelector(".skeletons") && document.querySelector("h1, .auth-form h2, [role=alert]")'); await evaluate('return document.fonts.ready.then(() => true);'); };
    const viewport = async width => {
      await send('Emulation.setDeviceMetricsOverride', { width, height: ({320:568,360:800,375:812,390:844,430:932,768:1024})[width] || 900, deviceScaleFactor: 1, mobile: width < 768 });
      await send('Emulation.setTouchEmulationEnabled', { enabled: width < 768 });
    };
    const click = async selector => {
      const point = await evaluate(`const node=[...document.querySelectorAll(${JSON.stringify(selector)})].find(n=>n.getClientRects().length); if(!node)throw new Error('Controllo non disponibile'); node.scrollIntoView({block:'center',behavior:'instant'}); const r=node.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2,width:innerWidth};`);
      if (point.width < 768) { await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:point.x,y:point.y}]}); await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]}); }
      else { await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1}); await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1}); }
    };
    const fillInputs = values => evaluate(`const values=${JSON.stringify(values)}; for(const [name,value] of Object.entries(values)){const input=document.querySelector('[name="'+name+'"]');if(!input)continue;const prototype=input.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));}`);
    const useTextPicker = async (name, value, suggested = false) => {
      await evaluate(`document.querySelector('input[name="${name}"]').parentElement.querySelector('.ea-picker-trigger').click();`);
      await waitFor('document.querySelector(".ea-picker-popup input")');
      await evaluate(`const input=document.querySelector('.ea-picker-popup input');input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input',{bubbles:true}));input.focus();`);
      if (suggested) await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
      await waitFor('!document.querySelector(".ea-picker-popup")');
    };
    const check = async (path, width) => {
      const result = await evaluate(`return { width: innerWidth, scroll: document.documentElement.scrollWidth, errors: [...document.querySelectorAll('.error-boundary')].map(n => n.textContent), heading: document.querySelector('.page-heading') ? getComputedStyle(document.querySelector('.page-heading')).position : 'static', add: [...document.querySelectorAll('.action-add')].filter(n => n.getClientRects().length).map(n => ({ label: n.getAttribute('aria-label'), text: n.textContent.trim(), width: n.getBoundingClientRect().width, height: n.getBoundingClientRect().height, plus: !!n.querySelector('.bi-plus-lg') })), overflow: [...document.querySelectorAll('main *')].filter(n => {const r=n.getBoundingClientRect();return r.width && r.right>innerWidth+1 && getComputedStyle(n).position !== 'fixed';}).slice(0,5).map(n => n.className) };`);
      assert.ok(result.scroll <= result.width + 1, `${path} @ ${width}: horizontal overflow ${JSON.stringify(result)}`);
      assert.equal(result.heading, 'static', `${path}: heading scrolls`);
      for (const add of result.add) { assert.ok(add.label?.length > 5, `${path}: specific accessible creation label`); assert.equal(add.text, '', `${path}: plus only`); assert.equal(add.plus, true); assert.ok(add.width >= 44 && add.height >= 44, `${path}: touch target ${JSON.stringify(add)}`); }
    };
    const routes = ['/dashboard', '/shipments', '/history', '/pickups', '/messages', `/shipments/${slug}`, `/messages/${slug}`, '/pickups/new', `/shipments/${slug}/edit`, '/rates', '/statistics', '/pending', `/pending/${slug}`, '/notifications', '/profile', '/settings', `/shipments/${slug}/label`];
    for (const width of [320, 360, 375, 390, 430, 768, 1024, 1440]) {
      await scenario(`${width}px: tutte le pagine senza overflow e con creazione accessibile`, async () => {
        await viewport(width);
        for (const path of routes) { await navigate(path); await check(path, width); }
      });
    }
    await scenario('shell senza margini residui, marchio allineato e aggiunta centrata', async () => {
      for (const width of [375, 760, 767, 768, 991, 992, 1024, 1250, 1440]) {
        await viewport(width); await navigate('/statistics');
        const geometry = await evaluate(`const workspace=document.querySelector('.workspace').getBoundingClientRect(); return {left:workspace.left,right:workspace.right,available:document.documentElement.clientWidth,menu:getComputedStyle(document.querySelector('.menu-toggle')).display};`);
        assert.ok(Math.abs(geometry.right - geometry.available) <= 1, JSON.stringify({width, ...geometry}));
        assert.equal(geometry.left, width < 992 ? 0 : 262);
        if (width < 992) await evaluate('document.querySelector(".menu-toggle").click();');
        const brand = await evaluate(`const logo=document.querySelector('.sidebar .ea-logo'),box=logo.getBoundingClientRect(),rail=document.querySelector('.sidebar').getBoundingClientRect(),sidebar=document.querySelector('.sidebar-content').getBoundingClientRect(), button=document.querySelector('.portal-create').getBoundingClientRect();return {ratio:box.width/box.height,inside:box.left>=rail.left&&box.right<=rail.right&&box.height>=48,center:Math.abs((sidebar.left+sidebar.right-button.left-button.right)/2),label:logo.getAttribute('aria-label'),raster:document.querySelectorAll('.sidebar img').length,ink:getComputedStyle(logo.querySelector('.ea-logo-ink')).fill};`);
        assert.ok(brand.inside && Math.abs(brand.ratio - 601.36 / 301.1) < .02 && brand.center <= 1, JSON.stringify({width,...brand}));
        assert.equal(brand.label, 'EA-Express');
        assert.equal(brand.raster, 0);
        assert.equal(brand.ink, 'rgb(246, 248, 247)');
        if (width < 992) await evaluate('document.querySelector(".sidebar-close").click();');
      }
    });
    await scenario('spedizioni, messaggi e sospesi separano ogni entità con uno spazio coerente', async () => {
      for (const width of [320,375,390,430,768,1440]) {
        await viewport(width);
        for (const [path, selector] of [['/shipments','.shipment-card'],['/messages','.shipment-card'],['/pending','.pending-account-panel']]) {
          await navigate(path);
          const gaps = await evaluate(`const nodes=[...document.querySelectorAll('${selector}')];return nodes.slice(1).map((node,index)=>{const current=node.getBoundingClientRect(),previous=nodes[index].getBoundingClientRect();return current.top<previous.bottom?current.left-previous.right:current.top-previous.bottom;});`);
          assert.ok(gaps.length && gaps.every(gap=>gap>=16),JSON.stringify({path,width,gaps}));
          await check(path,width);
        }
      }
    });
    await scenario('pagina 404: risorse assenti, countdown, redirect e pulizia timer; 403 neutra e 500 resta errore', async () => {
      await viewport(390); await navigate('/pagina-inesistente');
      assert.match(await evaluate('return document.querySelector(".not-found-page").textContent;'),/Error Not Found 404.*5 secondi/s);
      await new Promise(resolve=>setTimeout(resolve,1100));
      assert.match(await evaluate('return document.querySelector(".not-found-page [role=status]").textContent;'),/4 secondi/);
      await evaluate('document.querySelector(".not-found-page a").click();');
      await waitFor('location.pathname === "/dashboard" && !document.querySelector(".skeletons")');
      await evaluate(`document.querySelector('a[href="/rates"]').click();`);
      await waitFor('location.pathname === "/rates"');
      await new Promise(resolve=>setTimeout(resolve,4100));
      assert.equal(await evaluate('return location.pathname;'),'/rates');
      try {
        resourceStatus=404;
        for (const path of [`/shipments/${slug}`,`/shipments/${slug}/edit`,`/shipments/${slug}/label`,`/pending/${slug}`]) {
          await navigate(path);
          assert.ok(await evaluate('return !!document.querySelector(".not-found-page");'),path);
        }
        resourceStatus=403; await navigate(`/shipments/${slug}`);
        const unavailable=await evaluate('const page=document.querySelector(".unavailable-page");return page && {text:page.textContent,back:!!page.querySelector("button"),home:page.querySelector("a")?.getAttribute("href")};');
        assert.match(unavailable.text,/Pagina non disponibile/); assert.doesNotMatch(unavailable.text,/clienti|staff|riservat|permess/i);
        assert.equal(unavailable.back,true); assert.equal(unavailable.home,'/dashboard');
        resourceStatus=500; await navigate(`/shipments/${slug}`);
        assert.equal(await evaluate('return !!document.querySelector(".not-found-page");'),false);
        assert.ok(await evaluate('return !!document.querySelector("[role=alert]");'));
      } finally { resourceStatus=0; }
      await navigate('/pagina-inesistente');
      await new Promise(resolve=>setTimeout(resolve,5200));
      await waitFor('location.pathname === "/dashboard"');
    });
    await scenario('fuori regione: il solo comune propone i CAP e la scelta aggiorna la tariffa', async () => {
      await viewport(390);
      await navigate('/pickups/new');
      await evaluate("const service=document.querySelector('[name=shipping_type]');service.value='external';service.dispatchEvent(new Event('change',{bubbles:true}));");
      for (const [city, codes] of [['Torino', ['10121','10128']], ['Milano', ['20121','20122']]]) {
        await fillInputs({delivery_city:city, delivery_postal_code:''});
        await waitFor(`document.querySelector('.postal-options select')?.lastElementChild?.value === ${JSON.stringify(codes[1])}`);
        assert.deepEqual(await evaluate("return [...document.querySelector('.postal-options select').options].map(option=>option.value).filter(Boolean);"), codes);
        await click('.postal-options .ea-picker-trigger');
        await waitFor("document.querySelector('.ea-picker-popup [role=option]')");
        await evaluate(`const option=[...document.querySelectorAll('.ea-picker-popup [role=option]')].find(item=>item.textContent.trim()===${JSON.stringify(codes[1])});option.click();`);
        await waitFor("document.querySelector('.shipping-quote-summary').dataset.state === 'ready' && !document.querySelector('.postal-options')");
        assert.equal(await evaluate("return document.querySelector('[name=delivery_postal_code]').value;"), codes[1]);
        assert.match(await evaluate("return document.querySelector('.shipping-quote-summary strong').textContent;"), /7,00/);
      }
    });
    await scenario('zona disattivata: messaggio e blocco riepilogo; digitazione incompleta e zone attive restano distinte', async () => {
      await viewport(320); await navigate('/pickups/new');
      try {
        inactiveZone=true;
        await fillInputs({delivery_city:'Caserta',delivery_postal_code:'81100'});
        await waitFor('document.querySelector(".shipping-quote-summary").dataset.state === "inactive"');
        assert.match(await evaluate('return document.querySelector(".shipping-quote-summary").textContent;'),/Al momento questa zona non è attiva per le consegne, ma sarà presto disponibile\./);
        assert.equal(await evaluate('return document.querySelector(".booking-review-button").disabled;'),true);
        await fillInputs({delivery_city:'Casert'});
        await waitFor('document.querySelector(".shipping-quote-summary").dataset.state === "unavailable"');
        assert.doesNotMatch(await evaluate('return document.querySelector(".shipping-quote-summary").textContent;'),/questa zona non è attiva/);
        inactiveZone=false;
        await fillInputs({delivery_city:'Caserta'});
        await waitFor('document.querySelector(".shipping-quote-summary").dataset.state === "ready"');
        assert.equal(await evaluate('return document.querySelector(".booking-review-button").disabled;'),false);
      } finally { inactiveZone=false; }
    });
    await scenario('aggiornamenti realtime raggruppati e risposte lente dei vecchi filtri ignorate', async () => {
      await viewport(390); await navigate('/shipments');
      const before=orderRequests.length;
      await evaluate(`return (async()=>{for(let index=0;index<40;index++){window.dispatchEvent(new CustomEvent('ea:workspace-updated',{detail:{kind:'orders'}}));await new Promise(resolve=>setTimeout(resolve,4));}})();`);
      await new Promise(resolve=>setTimeout(resolve,450));
      assert.equal(orderRequests.length,before+1);
      await fillInputs({q:'Lento'});
      await evaluate('document.querySelector(".action-search").click();');
      await waitFor('location.search.includes("Lento")');
      await fillInputs({q:'Veloce'});
      await evaluate('document.querySelector(".action-search").click();');
      await waitFor('document.querySelector(".order-display-name")?.textContent === "Risultato Veloce"');
      await new Promise(resolve=>setTimeout(resolve,800));
      assert.equal(await evaluate('return document.querySelector(".order-display-name").textContent;'),'Risultato Veloce');
    });
    await scenario('menu tablet: tastiera, backdrop, navigazione e ridimensionamento', async () => {
      await viewport(768); await navigate('/dashboard');
      await evaluate('document.querySelector(".menu-toggle").click();');
      await waitFor('document.querySelector(".sidebar").classList.contains("is-open")');
      await waitFor('document.activeElement === document.querySelector(".sidebar-close")');
      await send('Input.dispatchKeyEvent', { type:'keyDown', key:'Tab', code:'Tab', windowsVirtualKeyCode:9, modifiers:8 });
      assert.equal(await evaluate('return document.activeElement === document.querySelector(".logout");'), true);
      await send('Input.dispatchKeyEvent', { type:'keyDown', key:'Tab', code:'Tab', windowsVirtualKeyCode:9 });
      await waitFor('document.activeElement === document.querySelector(".sidebar-close")');
      await send('Input.dispatchKeyEvent', { type:'keyDown', key:'Escape', code:'Escape', windowsVirtualKeyCode:27 });
      assert.equal(await evaluate('return document.activeElement === document.querySelector(".menu-toggle") && !document.querySelector(".workspace").inert && document.body.style.overflow !== "hidden";'), true);
      await evaluate('document.querySelector(".menu-toggle").click();');
      await waitFor('document.querySelector(".nav-backdrop")');
      await evaluate('document.querySelector(".nav-backdrop").click();');
      assert.equal(await evaluate('return !document.querySelector(".nav-backdrop");'), true);
      await evaluate('document.querySelector(".menu-toggle").click();');
      await waitFor('document.querySelector(".nav-backdrop")');
      await evaluate(`document.querySelector('.sidebar a[href="/pending"]').click();`);
      await waitFor('document.querySelector("h1").textContent === "Sospesi"');
      assert.equal(await evaluate('return !document.querySelector(".workspace").inert && !document.querySelector(".nav-backdrop");'), true);
      await evaluate('document.querySelector(".menu-toggle").click();');
      await viewport(1024);
      await waitFor('!document.querySelector(".nav-backdrop") && !document.querySelector(".workspace").inert && document.body.style.overflow !== "hidden"');
      await viewport(768);
      await waitFor('!document.querySelector(".sidebar").classList.contains("is-open")');
    });
    await scenario('statistiche distanziate e grafici interattivi contenuti', async () => {
      for (const width of [375,768,1024,1440]) {
        await viewport(width); await navigate('/statistics');
        const spacing = await evaluate(`const nodes=[...document.querySelector('.statistics-workspace').children];return nodes.slice(1).map((node,index)=>({gap:node.getBoundingClientRect().top-nodes[index].getBoundingClientRect().bottom,width:node.getBoundingClientRect().width,parent:node.parentElement.getBoundingClientRect().width}));`);
        assert.ok(spacing.every(item=>item.gap >= 20 && item.width <= item.parent + 1), JSON.stringify({width,spacing}));
        await evaluate('document.querySelector(".volume-row[aria-pressed=false]").click();');
        assert.match(await evaluate('return document.querySelector(".service-detail").textContent;'), /Fuori regione/);
        await evaluate('document.querySelector(".chart-legend button").click();');
        await waitFor('document.querySelector(".chart-legend button").getAttribute("aria-pressed") === "false"');
      }
    });
    await scenario('periodo statistiche: estremi, ordine date, errore 422 nel filtro mobile e reset', async () => {
      for (const width of [320,768,1440]) {
        await viewport(width); await navigate('/statistics');
        if (width<768) await evaluate('document.querySelector(".filter-more").click();');
        await fillInputs({from:'2026-11-10',to:'2026-11-01'});
        const before=statisticsRequests.length;
        await evaluate('document.querySelector(".portal-filter-toolbar").requestSubmit();');
        await waitFor('document.querySelector("input[name=to]").getAttribute("aria-invalid") === "true"');
        assert.match(await evaluate('return document.querySelector("input[name=to]").closest(".field").textContent;'),/successiva/);
        assert.equal(statisticsRequests.length,before);
        await fillInputs({to:'2026-11-30'});
        await evaluate('document.querySelector(".portal-filter-toolbar").requestSubmit();');
        await waitFor('location.search.includes("to=2026-11-30") && !document.querySelector(".skeletons")');
        assert.equal(statisticsRequests.at(-1).from,'2026-11-10');
        assert.equal(statisticsRequests.at(-1).to,'2026-11-30');
        assert.equal(statisticsRequests.at(-1).period,'custom');
        try {
          statisticsError=true;
          if (width<768) await evaluate('document.querySelector(".filter-more").click();');
          await fillInputs({to:'2026-12-01'});
          await evaluate('document.querySelector(".portal-filter-toolbar").requestSubmit();');
          await waitFor('document.querySelector("input[name=to]").getAttribute("aria-invalid") === "true"');
          assert.match(await evaluate('return document.querySelector("input[name=to]").closest(".field").textContent;'),/periodo selezionato/);
          if(width<768) assert.ok(await evaluate('return !!document.querySelector(".ea-modal[open]");'));
          await waitFor('document.activeElement === document.querySelector("input[name=to]").nextElementSibling');
        } finally { statisticsError=false; }
        await evaluate('document.querySelector(".portal-filter-toolbar .action-reset").click();');
        await waitFor('location.search === "" && !document.querySelector(".skeletons")');
        await check('/statistics valid and reset',width);
      }
    });
    await scenario('sospesi: vista iniziale da saldare, filtri parziali e saldati, archivio e paginazione server', async () => {
      for(const width of [320,768,1440]) {
        await viewport(width);await navigate('/pending');
        assert.equal(pendingRequests.at(-1).view,'open');
        for(const view of ['partial','settled','all']) {
          if(width<768) await evaluate('document.querySelector(".filter-more").click();');
          await evaluate(`const input=document.querySelector('select[name=view]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(input,'${view}');input.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.portal-filter-toolbar').requestSubmit();`);
          await waitFor(`location.search.includes('view=${view}') && document.querySelector('.pending-account-panel')?.textContent.includes(' · ${view} · pagina 1')`);
          assert.equal(pendingRequests.at(-1).view,view);
          assert.equal(await evaluate('return document.querySelector("h1").textContent;'),view==='settled'?'Archivio Sospesi':'Sospesi');
          await evaluate(`document.querySelector('.pagination button[aria-label="Pagina successiva"]').click();`);
          await waitFor(`location.search.includes('page=2') && document.querySelector('.pending-account-panel')?.textContent.includes(' · ${view} · pagina 2')`);
          assert.equal(pendingRequests.at(-1).view,view);
          assert.equal(pendingRequests.at(-1).page,'2');
          await check('/pending filtered',width);
        }
      }
    });
    await scenario('filtri: colori semantici, applicazione e reset della ricerca', async () => {
      await viewport(1024); await navigate('/rates');
      const colors = await evaluate(`const search=document.querySelector('.action-search'),reset=document.querySelector('.action-reset');const token=name=>getComputedStyle(document.documentElement).getPropertyValue(name).trim();return {search:getComputedStyle(search).getPropertyValue('--action-color').trim(),reset:getComputedStyle(reset).getPropertyValue('--action-color').trim(),filter:getComputedStyle(document.querySelector('.filter-more')).backgroundColor,searchBackground:getComputedStyle(search).backgroundColor,brand:token('--ea-brand'),info:token('--ea-info')};`);
      assert.equal(colors.search,colors.brand); assert.equal(colors.reset,colors.info); assert.equal(colors.filter,colors.searchBackground);
      await evaluate('const input=document.querySelector("input[name=q]");input.value="Caserta";input.dispatchEvent(new Event("input",{bubbles:true}));document.querySelector(".action-search").click();');
      await waitFor('location.search.includes("q=Caserta")');
      await evaluate('document.querySelector(".action-reset").click();');
      await waitFor('location.search === "" && document.querySelector("input[name=q]").value === ""');
    });
    await scenario('messaggi: solo conversazioni avviate con anteprima, chiuse in sola lettura e storico separato', async () => {
      for (const width of [320, 390, 768, 1440]) {
        await viewport(width); conversationRequests.length = 0;
        await navigate('/messages');
        await waitFor('document.querySelectorAll(".shipment-card").length === 2');
        const cards = await evaluate('return [...document.querySelectorAll(".shipment-card")].map(card=>({closed:card.classList.contains("is-closed"),chip:!!card.querySelector(".conversation-closed-chip"),preview:card.querySelector(".conversation-preview")?.textContent||"",count:card.querySelector(".message-count")?.textContent||"",overflow:[...card.querySelectorAll("*")].some(node=>node.getBoundingClientRect().right>card.getBoundingClientRect().right+1)}));');
        assert.deepEqual(cards.map(card => card.closed), [false, true], JSON.stringify(cards));
        assert.ok(!cards[0].chip && cards[1].chip && /^EA-Express:/.test(cards[0].preview) && /^Tu:/.test(cards[1].preview) && /1 da leggere/.test(cards[0].count) && /2 messaggi/.test(cards[1].count), JSON.stringify(cards));
        assert.ok(cards.every(card => !card.overflow), JSON.stringify({ width, cards }));
        assert.equal(conversationRequests.length, 1);
        await check('/messages', width);
      }
      await evaluate('const select=document.querySelector("select[name=filter]");if(select){select.value="closed";select.dispatchEvent(new Event("change",{bubbles:true}));} document.querySelector(".action-search")?.click();');
      await waitFor('location.search.includes("filter=closed")');
      assert.equal(conversationRequests.at(-1).filter, 'closed');
      closedThread = true;
      try {
        for (const width of [390, 1440]) {
          await viewport(width);
          await navigate(`/messages/${slug}`);
          await waitFor('document.querySelector(".conversation-closed")');
          assert.equal(await evaluate('return !!document.querySelector(".message-compose");'), false);
          assert.match(await evaluate('return document.querySelector(".conversation h2").textContent;'), /Conversazione chiusa/);
          await check(`/messages/${slug}`, width);
          await navigate(`/shipments/${slug}`);
          await waitFor('document.querySelector(".request-details")');
          assert.deepEqual(await evaluate('return [...document.querySelectorAll(".request-details a[aria-label]")].map(link=>link.getAttribute("aria-label"));'), ['Rileggi la conversazione']);
          assert.match(await evaluate('return document.querySelector(".page-back-icon")?.getAttribute("href") || "";'), /\/history/);
        }
      } finally { closedThread = false; }
      await viewport(1440); listRequests.length = 0;
      await navigate('/history');
      assert.match(await evaluate('return document.querySelector("h1").textContent;'), /Storico ordini/);
      assert.equal(listRequests.at(-1).section, 'history');
      assert.deepEqual(await evaluate('return [...document.querySelectorAll("select[name=status] option")].map(option=>option.value).filter(Boolean);'), ['delivered', 'rejected', 'cancelled']);
      assert.equal(await evaluate('return document.querySelector(".sidebar a[href=\'/history\']")?.textContent.trim();'), 'Storico ordini');
      await navigate('/shipments');
      assert.equal(listRequests.at(-1).section, 'active');
      assert.ok(!(await evaluate('return [...document.querySelectorAll("select[name=status] option")].map(option=>option.value);')).some(value => ['delivered', 'rejected', 'cancelled'].includes(value)));
    });
    await scenario('apertura ripetuta delle spedizioni: una lettura interrotta prima della risposta non mostra errori', async () => {
      await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/v1/customer/orders/*', requestStage: 'Request' }] });
      try {
        for (const width of [1440, 390]) {
          await viewport(width);
          for (let attempt = 0; attempt < 4; attempt++) {
            await navigate('/shipments');
            failReads = attempt % 2 === 0 ? 1 : 0;
            const before = failedReads;
            await click('.shipment-card');
            await waitFor('location.pathname.startsWith("/shipments/") && (document.querySelector(".detail-grid") || [...document.querySelectorAll(".panel button")].some(button=>/Riprova/.test(button.textContent)))');
            const state = await evaluate('return {detail:!!document.querySelector(".detail-grid"),error:[...document.querySelectorAll(".panel button")].some(button=>/Riprova/.test(button.textContent))};');
            assert.ok(state.detail && !state.error, JSON.stringify({width,attempt,state}));
            assert.equal(failedReads - before, attempt % 2 === 0 ? 1 : 0);
            await evaluate('history.back();');
            await waitFor('location.pathname === "/shipments" && document.querySelector(".shipment-card")');
            await click('.shipment-card');
            await waitFor('location.pathname.startsWith("/shipments/") && document.querySelector(".detail-grid")');
          }
        }
        failReads = 2;
        await viewport(390); await navigate('/shipments');
        await click('.shipment-card');
        await waitFor('[...document.querySelectorAll(".panel button")].some(button=>/Riprova/.test(button.textContent))');
        assert.equal(failReads, 0, 'la lettura viene ripetuta una sola volta: due interruzioni consecutive restano visibili');
        await evaluate('[...document.querySelectorAll(".panel button")].find(button=>/Riprova/.test(button.textContent)).click();');
        await waitFor('document.querySelector(".detail-grid")');
      } finally {
        failReads = 0;
        await send('Fetch.disable');
      }
    });

    await scenario('segnalazioni: anteprime reali con la CSP di produzione, ordine, rimozione e file non immagine', async () => {
      productionCsp = true;
      try {
        for (const width of [1440, 390]) {
          await viewport(width); await navigate('/feedback');
          const add = count => evaluate(`return (async()=>{const c=document.createElement('canvas');c.width=640;c.height=400;const g=c.getContext('2d');g.fillStyle='#1d4ed8';g.fillRect(0,0,640,400);const blob=await new Promise(r=>c.toBlob(r,'image/png'));const files=[new File([blob],'prima.png',{type:'image/png'}),new File(['%PDF-1.4'],'ricevuta.pdf',{type:'application/pdf'}),new File(['log'],'log.txt',{type:'text/plain'}),new File([blob],'seconda.png',{type:'image/png',lastModified:1})].slice(0,${count});const input=document.querySelector('.feedback-dropzone input');const dt=new DataTransfer();files.forEach(f=>dt.items.add(f));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true;})();`);
          const state = () => evaluate('const images=[...document.querySelectorAll(".feedback-dropzone img, .feedback-files img")];return {single:document.querySelector(".feedback-dropzone").classList.contains("has-single"),strip:document.querySelector(".feedback-files")?.classList.contains("is-strip")||false,names:[...document.querySelectorAll(".feedback-files li strong, .feedback-dropzone-preview strong")].map(n=>n.textContent),images:images.length,loaded:images.filter(i=>i.complete&&i.naturalWidth>0).length,data:images.every(i=>i.src.startsWith("data:image/")),icons:document.querySelectorAll(".feedback-files .feedback-file-icon:not(.is-loading)").length,loading:document.querySelectorAll(".is-loading").length,scroll:document.documentElement.scrollWidth<=innerWidth+1};');
          await add(1);
          await waitFor('[...document.querySelectorAll(".feedback-dropzone-preview img")].some(i=>i.complete&&i.naturalWidth>0)');
          let current = await state();
          assert.ok(current.single && current.images === 1 && current.loaded === 1 && current.data && current.scroll, JSON.stringify({width,current}));
          await evaluate('document.querySelector(".feedback-dropzone-preview .feedback-file-remove").click();');
          await waitFor('!document.querySelector(".feedback-dropzone").classList.contains("has-single")');
          await add(4);
          await waitFor('document.querySelectorAll(".feedback-files li").length === 4 && [...document.querySelectorAll(".feedback-files img")].filter(i=>i.complete&&i.naturalWidth>0).length === 2');
          current = await state();
          assert.deepEqual(current.names, ['prima.png', 'ricevuta.pdf', 'log.txt', 'seconda.png'], JSON.stringify({width,current}));
          assert.ok(current.strip && current.images === 2 && current.loaded === 2 && current.data && current.icons === 2 && current.loading === 0 && current.scroll, JSON.stringify({width,current}));
          await evaluate('document.querySelectorAll(".feedback-files .feedback-file-remove")[1].click();');
          await waitFor('document.querySelectorAll(".feedback-files li").length === 3');
          current = await state();
          assert.deepEqual(current.names, ['prima.png', 'log.txt', 'seconda.png']);
          assert.ok(current.loaded === 2 && current.icons === 1, JSON.stringify({width,current}));
        }
      } finally {
        productionCsp = false;
      }
    });

    await scenario('aggiornamento del portale con una scheda aperta: la spedizione si apre dopo un solo ricaricamento', async () => {
      for (const width of [1440, 390]) {
        await viewport(width); await navigate('/shipments');
        await evaluate('sessionStorage.removeItem("ea:stale-build-reload"); window.__oldPage = true;');
        staleAsset = /\/assets\/OrderDetailPage-[^/]+\.js$/;
        const served = staleAssetServed;
        const documentsBeforeClick = shipmentDocumentRequests;
        await waitFor('document.querySelector(".shipment-card")');
        await evaluate('document.querySelector(".shipment-card").click();');
        await waitFor(`!window.__oldPage && location.pathname === "/shipments/${slug}" && document.querySelector(".detail-grid")`, { duringReload: true });
        assert.equal(shipmentDocumentRequests - documentsBeforeClick, 1);
        assert.equal(staleAssetServed - served, 1);
        assert.equal(await evaluate('return /Qualcosa non ha funzionato/.test(document.body.textContent);'), false);
      }
      await viewport(1440); await navigate('/shipments');
      await evaluate('sessionStorage.setItem("ea:stale-build-reload", String(Date.now())); window.__samePage = true;');
      staleAsset = /\/assets\/OrderDetailPage-[^/]+\.js$/;
      await click('.shipment-card');
      await waitFor('/Qualcosa non ha funzionato/.test(document.body.textContent)');
      assert.equal(await evaluate('return window.__samePage === true;'), true, 'nessun secondo ricaricamento automatico in loop');
      staleAsset = null;
    });

    await scenario('stato e cronologia spedizione restano disponibili senza controlli ritardi', async () => {
      await viewport(390); await navigate(`/shipments/${slug}`);
      assert.match(await evaluate('return document.querySelector(".order-statuses").textContent;'), /In consegna/);
      assert.match(await evaluate('return document.querySelector(".timeline").textContent;'), /Spedizione in consegna/);
      assert.equal(await evaluate('return document.querySelector(".delay-notice,.status-delay");'), null);
    });
    await scenario('modali: contenimento, tooltip hover e focus ed Escape a tutte le larghezze', async () => {
      for (const width of [320,375,768,1024,1440]) {
      await viewport(width); await navigate('/shipments');
      await evaluate('const trigger=document.querySelector(".portal-filter-actions .button");trigger.focus();trigger.click();');
      await evaluate('return Promise.all(document.querySelector("dialog[open]").getAnimations().map(animation => animation.finished)).then(() => true);');
      const modal = await evaluate('const d=document.querySelector("dialog[open]"); const r=d.getBoundingClientRect(); return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight,focused:d.contains(document.activeElement),active:document.activeElement.outerHTML.slice(0,300)};');
      assert.ok(modal.left>=0 && modal.right<=modal.width && modal.top>=0 && modal.bottom<=modal.height && modal.focused, JSON.stringify(modal));
      assert.ok(await evaluate('return document.querySelector("dialog[open] .modal-heading > button").getBoundingClientRect().width;') >= 44);
      const closeSelector = 'dialog[open] .modal-heading > button';
      const close = await evaluate(`const r=document.querySelector('${closeSelector}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};`);
      for (const mode of ['hover','focus']) {
        if (mode === 'hover') await send('Input.dispatchMouseEvent',{type:'mouseMoved',...close});
        else { await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0}); await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9}); await evaluate(`document.querySelector('${closeSelector}').focus();`); }
        await waitFor('document.querySelector(".ea-tooltip")');
        const bounds = await evaluate(`const b=document.querySelector('${closeSelector}'),tooltip=document.querySelector('.ea-tooltip'),r=tooltip.getBoundingClientRect();return {content:tooltip.textContent,left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight,described:b.getAttribute('aria-describedby').split(' ').includes(tooltip.id)};`);
        assert.equal(bounds.content,'Chiudi');
        assert.ok(bounds.described && bounds.left>=0 && bounds.right<=bounds.width && bounds.top>=0 && bounds.bottom<=bounds.height,JSON.stringify({mode,bounds}));
      }
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
      await waitFor('!document.querySelector("dialog[open]")');
      assert.equal(await evaluate('return document.activeElement === document.querySelector(".portal-filter-actions .button");'), true);
      }
    });
    await scenario('tooltip ai bordi: cambio lato, testo lungo, tastiera e pressione prolungata touch', async () => {
      for (const width of [320,360,375,390,430,768,1440]) {
        await viewport(width); await navigate('/dashboard');
        for (const side of ['left','right']) {
          await evaluate(`const button=document.querySelector('.dashboard-actions .action-add');button.style.cssText='position:fixed;${side}:0;top:0;z-index:4000;';button.dataset.tooltip='Prenota una nuova spedizione per un destinatario con un nome molto lungo e un indirizzo completo';button.focus();`);
          await waitFor('document.querySelector(".ea-tooltip")');
          const tooltip=await evaluate('const r=document.querySelector(".ea-tooltip").getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,w:innerWidth,h:innerHeight};');
          assert.ok(tooltip.left>=8 && tooltip.right<=tooltip.w-7 && tooltip.top>=8 && tooltip.bottom<=tooltip.h-7,JSON.stringify({width,side,tooltip}));
          await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
          assert.equal(await evaluate('return !!document.querySelector(".ea-tooltip");'),false);
          await evaluate('document.querySelector(".dashboard-actions .action-add").blur();');
        }
        if (width<768) {
          await evaluate('document.querySelector(".dashboard-actions .action-add").style.cssText="";document.querySelector(".menu-toggle").focus();');
          const point=await evaluate('const r=document.querySelector(".portal-mobile-nav .mobile-create").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};');
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
          await new Promise(resolve=>setTimeout(resolve,500));
          await waitFor('document.querySelector(".ea-tooltip")');
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          assert.equal(await evaluate('return location.pathname;'),'/dashboard');
          assert.match(await evaluate('return document.querySelector(".ea-tooltip").textContent;'),/Prenota/);
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:8,y:110}]});
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await waitFor('!document.querySelector(".ea-tooltip")');
        }
      }
    });
    await scenario('card spedizioni: percorsi completi e rider presenti su elenchi e dashboard; navbar mobile senza titolo', async () => {
      for (const width of [320,360,375,390,430,768,1440]) {
        await viewport(width);
        for (const path of ['/dashboard','/shipments','/history','/pickups','/messages']) {
          await navigate(path);
          const routes=await evaluate('return [...document.querySelectorAll(".shipment-route")].map(node=>node.textContent);');
          assert.ok(routes.length>0,path);
          for (const route of routes) {
            for (const value of [order.store_name,order.recipient_name,order.pickup_address,order.pickup_street_number,order.pickup_postal_code,order.pickup_city,order.delivery_address,order.delivery_street_number,order.delivery_postal_code,order.delivery_city,order.rider.name]) assert.ok(route.includes(value),`${path}: ${value}`);
            assert.match(route,/Rider:/);
          }
          if (width<992) assert.equal(await evaluate('const title=document.querySelector(".topbar-label strong");return !!title?.getClientRects().length;'),false);
          await check(path,width);
        }
      }
    });
    await scenario('form: obbligatorietà, messaggi inline, CAP e importi, primo focus e correzione senza perdita di dati', async () => {
      for (const width of [320,360,375,390,430,768,1440]) {
        await viewport(width); await navigate('/pickups/new');
        await evaluate('document.querySelector(".booking-form").requestSubmit();');
        await waitFor('document.querySelector("input[name=pickup_address]").getAttribute("aria-invalid") === "true"');
        assert.equal(await evaluate('return document.activeElement.name;'),'pickup_address');
        assert.match(await evaluate('return document.querySelector("input[name=pickup_address]").closest(".field").textContent;'),/Questo campo è obbligatorio/);
        const labels=await evaluate('return [...document.querySelectorAll(".booking-form .field")].map(field=>{const input=field.querySelector("input,select,textarea"),label=field.querySelector("label");return {name:input.name,required:input.required&&!input.readOnly,mark:!!label.querySelector(".required-mark"),linked:label.htmlFor===input.id};});');
        assert.ok(labels.every(label=>label.required===label.mark && label.linked),JSON.stringify(labels));
        await fillInputs({pickup_address:'Via del test con indirizzo molto lungo per la verifica',pickup_postal_code:'123',parcel_value:'2,345'});
        await evaluate('document.querySelector(".booking-form").requestSubmit();');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_address]").getAttribute("aria-invalid");'),null);
        assert.match(await evaluate('return document.querySelector("input[name=pickup_postal_code]").closest(".field").textContent;'),/Il CAP deve contenere 5 cifre/);
        assert.match(await evaluate('return document.querySelector("input[name=parcel_value]").closest(".field").textContent;'),/al massimo due decimali/);
        await fillInputs({pickup_postal_code:'80100',parcel_value:'0,29'});
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_postal_code]").getAttribute("aria-invalid");'),null);
        assert.equal(await evaluate('return document.querySelector("input[name=parcel_value]").getAttribute("aria-invalid");'),null);
        await check('/pickups/new invalid fields',width);
      }
    });
    await scenario('consegna: CAP, provincia e regione obbligatori in creazione e modifica per ogni servizio', async () => {
      for (const path of ['/pickups/new', `/pickups/${slug}/edit`]) {
        await navigate(path);
        for (const service of ['external', 'regional']) {
          await evaluate(`const select=document.querySelector('[name="shipping_type"]');select.value=${JSON.stringify(service)};select.dispatchEvent(new Event('change',{bubbles:true}));`);
          await fillInputs({delivery_postal_code:'', delivery_province:'', delivery_region:''});
          const before = writes.length;
          await evaluate('document.querySelector(".booking-form").requestSubmit();');
          const fields = await evaluate('return ["delivery_postal_code","delivery_province","delivery_region"].map(name=>{const input=document.querySelector(`[name="${name}"]`);return {name,required:input.required,invalid:input.getAttribute("aria-invalid"),text:input.closest(".field").textContent};});');
          assert.ok(fields.every(field=>field.required && field.invalid==='true' && /Questo campo è obbligatorio/.test(field.text)),JSON.stringify({path,service,fields}));
          assert.equal(writes.length,before);
        }
      }
    });
    await scenario('annulla compilazione: cestino rosso accanto a Prosegui (solo freccia), entrambi sul margine destro del modulo, cestino a destra nel modale, filtri senza tipo mittente', async () => {
      for (const path of ['/shipments/new', `/shipments/${slug}/edit`]) for (const width of [320,390,768,1440]) {
        await viewport(width); await navigate(path);
        const form = await evaluate('const bar=document.querySelector(".booking-final-actions"),cancel=bar.querySelector(".booking-cancel"),next=bar.querySelector(".booking-review-button"),b=bar.getBoundingClientRect(),c=cancel.getBoundingClientRect(),n=next.getBoundingClientRect();return {text:cancel.textContent.trim(),label:cancel.getAttribute("aria-label"),icon:!!cancel.querySelector(".bi-trash"),nearNext:n.left-c.right>=0&&n.left-c.right<=16,nextText:next.textContent.trim(),nextLabel:next.getAttribute("aria-label"),nextIcon:!!next.querySelector(".bi-arrow-right"),nextRightEdge:Math.abs(b.right-n.right)<=1,cancelBeforeNext:c.right<n.left,sameRow:Math.abs((c.top+c.bottom)/2-(n.top+n.bottom)/2)<=2,touch:c.width>=40&&c.height>=40&&n.width>=44&&n.height>=44,scroll:document.documentElement.scrollWidth<=innerWidth+1};');
        assert.ok(form.text === '' && form.label === 'Annulla compilazione' && form.icon && form.nearNext && form.nextText === '' && form.nextLabel === 'Prosegui al riepilogo' && form.nextIcon && form.nextRightEdge && form.cancelBeforeNext && form.sameRow && form.touch && form.scroll, JSON.stringify({path,width,form}));
        const danger = await evaluate('const probe=document.createElement("span");probe.style.color="var(--ea-danger)";document.body.append(probe);const red=getComputedStyle(probe).color;probe.remove();return {red,background:getComputedStyle(document.querySelector(".booking-cancel")).backgroundColor};');
        assert.equal(danger.background, danger.red, JSON.stringify({path,width,danger}));
        await click('.booking-cancel');
        await waitFor('document.querySelector(".ea-modal[open] .modal-actions .action-delete")');
        const layout = await evaluate('const bar=document.querySelector(".ea-modal[open] .modal-actions"),back=bar.querySelector(".modal-back"),action=bar.querySelector(".action-delete"),r=bar.getBoundingClientRect(),b=back.getBoundingClientRect(),a=action.getBoundingClientRect();return {children:bar.children.length,backText:back.textContent.trim(),text:action.textContent.trim(),label:action.getAttribute("aria-label"),icon:!!action.querySelector(".bi-trash"),backLeft:b.right<a.left&&b.left-r.left<=24,actionRight:Math.abs((b.left-r.left)-(r.right-a.right))<=1,sameRow:Math.abs(b.top-a.top)<=2,round:Math.abs(a.width-a.height)<=2&&a.width>=40};');
        assert.ok(layout.children === 2 && layout.backText === '' && layout.text === '' && layout.label === 'Annulla compilazione' && layout.icon && layout.backLeft && layout.actionRight && layout.sameRow && layout.round, JSON.stringify({path,width,layout}));
        await evaluate('document.querySelector(".ea-modal[open] .modal-back").click();');
        await waitFor('!document.querySelector(".ea-modal[open]")');
      }
      await viewport(1440); await navigate('/shipments/new');
      await click('.booking-cancel');
      await waitFor('document.querySelector(".ea-modal[open] .modal-actions .action-delete")');
      await evaluate('document.querySelector(".ea-modal[open] .modal-actions .action-delete").click();');
      await waitFor('location.pathname === "/dashboard"');
      await viewport(390); await navigate('/shipments?sender_type=business');
      await evaluate('document.querySelector(".filter-more").click();');
      await waitFor('document.querySelector(".ea-modal[open]")');
      assert.equal(await evaluate('return !!document.querySelector(".ea-modal[open] [name=sender_type]");'),false);
      assert.doesNotMatch(await evaluate('return document.querySelector(".ea-modal[open]").textContent;'),/Tipo mittente/);
    });
    await scenario('percorso con il camion: le città restano intere a ogni lunghezza e larghezza', async () => {
      const original = {pickup_city: order.pickup_city, delivery_city: order.delivery_city, progress: order.progress};
      const statuses = ['received','accepted','rider_arriving','picked_up','in_transit','out_for_delivery','delivered'];
      Object.assign(order, {pickup_city: 'San Giuseppe Vesuviano', delivery_city: 'Giugliano in Campania', progress: {position: 4, state: 'moving', exception: null, steps: statuses.map((status, index) => ({status, label: status, state: index < 4 ? 'complete' : index === 4 ? 'current' : 'pending', at: null, optional: false, note: null}))}});
      try {
        for (const width of [320,390,1440]) {
          await viewport(width); await navigate(`/shipments/${slug}`);
          await waitFor('document.querySelectorAll(".trip-place").length === 2');
          const places = await evaluate('const scene=document.querySelector(".trip-scene").getBoundingClientRect();return [...document.querySelectorAll(".trip-place")].map(place=>{const box=place.getBoundingClientRect(),text=place.querySelector(":scope > span");return {text:text.textContent,clipped:text.scrollWidth>text.clientWidth+1,inside:box.left>=scene.left-1&&box.right<=scene.right+1&&box.bottom<=scene.bottom,left:box.left,right:box.right};});');
          assert.deepEqual(places.map(place=>place.text),['San Giuseppe Vesuviano','Giugliano in Campania']);
          assert.ok(places.every(place=>!place.clipped && place.inside) && places[0].right<=places[1].left,JSON.stringify({width,places}));
        }
      } finally { Object.assign(order, original); }
    });
    await scenario('password con occhio, intestazione del dettaglio, badge del servizio e condizioni beta', async () => {
      authenticated = false;
      try { for (const width of [360, 768, 1440]) {
        await viewport(width);
        for (const path of ['/login', '/register']) {
          await navigate(path);
          await fillInputs({ password: 'Segreta-di-prova-123' });
          const toggles = await evaluate('return [...document.querySelectorAll(".password-control")].map(control=>{const input=control.querySelector("input"),button=control.querySelector(".password-toggle"),i=input.getBoundingClientRect(),b=button.getBoundingClientRect();return {type:input.type,buttonType:button.type,label:button.getAttribute("aria-label"),pressed:button.getAttribute("aria-pressed"),inside:b.left>=i.left&&b.right<=i.right+1&&b.top>=i.top-1&&b.bottom<=i.bottom+1,size:Math.round(b.width)};});');
          assert.ok(toggles.length >= (path === '/register' ? 2 : 1), path);
          assert.ok(toggles.every(toggle => toggle.type === 'password' && toggle.buttonType === 'button' && toggle.label === 'Mostra password' && toggle.pressed === 'false' && toggle.inside && toggle.size >= 44), JSON.stringify({ path, width, toggles }));
          const writesBefore = writes.length;
          await click('.password-control .password-toggle');
          assert.deepEqual(await evaluate('const control=document.querySelector(".password-control");return {type:control.querySelector("input").type,value:control.querySelector("input").value,label:control.querySelector("button").getAttribute("aria-label"),pressed:control.querySelector("button").getAttribute("aria-pressed"),icon:control.querySelector("button i").className};'), { type: 'text', value: 'Segreta-di-prova-123', label: 'Nascondi password', pressed: 'true', icon: 'bi bi-eye-slash' });
          await evaluate('document.querySelector(".password-control .password-toggle").focus();');
          await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
          await waitFor('document.querySelector(".password-control input").type === "password"');
          assert.equal(writes.length, writesBefore, 'Il pulsante occhio non invia il modulo');
          assert.equal(await evaluate('return document.querySelector(".password-control input").value;'), 'Segreta-di-prova-123');
        }
        await navigate('/condizioni-beta');
        const beta = await evaluate('const logo=document.querySelector(".privacy-header").getBoundingClientRect(),back=document.querySelector(".beta-back a"),card=document.querySelector(".privacy-content").getBoundingClientRect(),b=back.getBoundingClientRect();return {order:logo.bottom<=b.top&&b.bottom<=card.top,text:back.textContent.trim(),label:back.getAttribute("aria-label")};');
        assert.ok(beta.order && beta.text === '' && beta.label.length > 5, JSON.stringify({ width, beta }));
      } } finally { authenticated = true; }
      for (const width of [360, 390, 768, 1440]) {
        await viewport(width); await navigate(`/shipments/${slug}`);
        const header = await evaluate('const toolbar=document.querySelector(".page-toolbar"),back=toolbar.querySelector(".page-back a"),print=toolbar.querySelector(".action-print"),b=back.getBoundingClientRect(),p=print.getBoundingClientRect(),state=document.querySelector(".order-state-actions"),badge=state.querySelector(".status").getBoundingClientRect(),edit=state.querySelector(".action-edit")?.getBoundingClientRect();const service=document.querySelector("#route-heading").closest(".panel").querySelector(".service-badge");return {sameRow:Math.abs((b.top+b.bottom)/2-(p.top+p.bottom)/2)<=2,backLeft:b.left<p.left,printRight:Math.abs(document.querySelector(".page-heading").getBoundingClientRect().right-p.right)<=2,backText:back.textContent.trim(),backLabel:back.getAttribute("aria-label"),stateRow:!edit||Math.abs((badge.top+badge.bottom)/2-(edit.top+edit.bottom)/2)<=3,overlap:edit?badge.right>edit.left:false,headerService:!!document.querySelector(".page-heading .service-badge"),service:service?.className,color:service&&getComputedStyle(service).color};');
        assert.ok(header.sameRow && header.backLeft && header.printRight && header.backText === '' && header.backLabel === 'Torna alle spedizioni', JSON.stringify({ width, header }));
        assert.ok(header.stateRow && !header.overlap && !header.headerService, JSON.stringify({ width, header }));
        assert.match(header.service, /service-badge--regional/);
        await check(`/shipments/${slug}`, width);
      }
    });
    await scenario('notifiche: priorità urgente rossa e standard verde con etichetta, nessuna priorità inventata', async () => {
      for (const width of [360, 390, 768, 1440]) {
        await viewport(width); await navigate('/notifications');
        await waitFor('document.querySelectorAll(".notification-group").length === 3');
        const badges = await evaluate('return [...document.querySelectorAll(".notification-group")].map(group=>{const badge=group.querySelector(".priority-badge");if(!badge)return null;const style=getComputedStyle(badge);const rgb=value=>{const parts=value.match(/[\\d.]+/g).slice(0,3).map(Number);return value.startsWith("color(")?parts.map(v=>v*255):parts;};const lum=c=>{const [r,g,b]=c.map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};const a=lum(rgb(style.color)),b=lum(rgb(style.backgroundColor));return {text:badge.textContent.trim(),color:rgb(style.color),contrast:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};});');
        assert.equal(badges[0].text, 'Urgente'); assert.equal(badges[1].text, 'Standard'); assert.equal(badges[2], null, 'senza dato nessun badge');
        assert.ok(badges[0].color[0] > badges[0].color[1] && badges[0].color[0] > badges[0].color[2], 'urgente rosso '+JSON.stringify(badges[0]));
        assert.ok(badges[1].color[1] > badges[1].color[0], 'standard verde '+JSON.stringify(badges[1]));
        assert.ok(badges[0].contrast >= 4.5 && badges[1].contrast >= 4.5, JSON.stringify(badges));
        assert.equal(await evaluate('return document.querySelector(".notification-group .mini-badge")?.textContent;'), '1 nuovi', 'lo stato di lettura resta distinto');
        await check('/notifications', width);
      }
    });
    await scenario('avvisi in tempo reale: solo le novità, apertura della spedizione e lettura', async () => {
      const notice = (id, title, is_message = false) => ({ id, title, reference: order.reference, order_slug: slug, is_message, read_at: null, created_at: '2026-10-23T12:00:00Z', customer_name: user.name });
      feedItems = [notice('gia-presente', 'Ordine confermato')];
      try {
        for (const width of [320, 1440]) {
          await viewport(width); await navigate('/dashboard'); await new Promise(resolve => setTimeout(resolve, 400));
          assert.equal(await evaluate('return document.querySelectorAll(".live-toast").length;'), 0);
          feedItems = [notice(`consegna-${width}`, 'In consegna'), ...feedItems];
          await evaluate('window.dispatchEvent(new CustomEvent("ea:workspace-updated", { detail: { kind: "sync" } }));');
          await waitFor('document.querySelectorAll(".live-toast").length === 1');
          const toast = await evaluate('const box=document.querySelector(".live-toast").getBoundingClientRect();return {text:document.querySelector(".live-toast").textContent,left:box.left,right:box.right,bottom:box.bottom,height:innerHeight};');
          assert.match(toast.text, /In consegna/);
          assert.ok(toast.left >= 0 && toast.right <= width && toast.bottom <= toast.height, JSON.stringify({width, toast}));
          await evaluate('document.querySelector(".live-toast-body").click();');
          await waitFor(`location.pathname === '/shipments/${slug}' && !document.querySelector(".live-toast")`);
          for (let attempt = 0; attempt < 50 && !writes.some(write => write.path === `/notifications/consegna-${width}/read`); attempt++) await new Promise(resolve => setTimeout(resolve, 40));
          assert.ok(writes.some(write => write.path === `/notifications/consegna-${width}/read`), `notifica letta ${width}`);
        }
      } finally { feedItems = []; }
    });
    await scenario('consegna completata: scritta e coriandoli una volta sola per spedizione', async () => {
      const original = {progress: order.progress, status: order.status};
      const statuses = ['received','accepted','rider_arriving','picked_up','in_transit','out_for_delivery','delivered'];
      order.status = 'delivered'; order.progress = {position: 6, state: 'arrived', exception: null, steps: statuses.map(status => ({status, label: status, state: 'complete', at: null, optional: false, note: null}))};
      try {
        await viewport(390); await evaluate('localStorage.removeItem("ea:delivered-celebrated");');
        await navigate(`/shipments/${slug}`);
        await waitFor('document.querySelector(".trip-arrived")');
        assert.equal(await evaluate('return document.querySelector(".trip-arrived").textContent;'), 'Consegnato!');
        assert.ok(await evaluate('return document.querySelectorAll(".trip-confetti > span").length;') > 0);
        await waitFor('!document.querySelector(".trip-confetti > span") && JSON.parse(localStorage.getItem("ea:delivered-celebrated") || "[]").length === 1');
        await navigate(`/shipments/${slug}`);
        await waitFor('document.querySelector(".trip-arrived")');
        assert.equal(await evaluate('return document.querySelectorAll(".trip-confetti > span").length;'), 0);
      } finally { Object.assign(order, original); }
    });
    await scenario('time picker: conferma allineata, limiti orario, tastiera e touch a tutte le larghezze richieste', async () => {
      for (const width of [320,360,375,390,430,768,1440]) {
        await viewport(width); await navigate('/pickups/new');
        await fillInputs({pickup_date:'2027-12-15',pickup_from:'09:00',pickup_to:'12:00'});
        await evaluate('document.querySelector("input[name=pickup_from]").nextElementSibling.click();');
        await waitFor('document.querySelector(".picker-time")');
        const bounds=await evaluate('const p=document.querySelector(".picker-time").getBoundingClientRect(),b=document.querySelector(".picker-time .action-confirm").getBoundingClientRect(),inputs=[...document.querySelectorAll(".time-popover-fields input")].map(input=>input.getBoundingClientRect());return {p:{left:p.left,right:p.right},button:{top:b.top,bottom:b.bottom,left:b.left,right:b.right,width:b.width,height:b.height},inputs:inputs.map(r=>({top:r.top,bottom:r.bottom,right:r.right}))};');
        assert.ok(bounds.p.left>=0 && bounds.p.right<=width && bounds.button.width>=44 && bounds.button.height>=44,JSON.stringify({width,bounds}));
        assert.ok(bounds.inputs.every(input=>Math.abs(input.top-bounds.button.top)<=1 && Math.abs(input.bottom-bounds.button.bottom)<=1 && input.right<=bounds.button.left),JSON.stringify({width,bounds}));
        await evaluate('const inputs=document.querySelectorAll(".time-popover-fields input");inputs[0].value="25";inputs[0].dispatchEvent(new Event("input",{bubbles:true}));');
        assert.equal(await evaluate('return document.querySelector(".picker-time .action-confirm").disabled;'),true);
        await evaluate('const input=document.querySelector(".time-popover-fields input");input.value="11";input.dispatchEvent(new Event("input",{bubbles:true}));');
        if (width<768) {
          const point=await evaluate('const r=document.querySelector(".picker-time .action-confirm").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2};');
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        } else await evaluate('document.querySelector(".picker-time .action-confirm").click();');
        await waitFor('!document.querySelector(".picker-time")');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_from]").value;'),'11:00');
      }
    });
    await scenario('prezzi: accettato verde, rifiutato rosso, nuova proposta blu, da confermare giallo senza importo finché non è concordato', async () => {
      await viewport(375);
      for (const [state, tone, variable] of [['agreed','green','--ea-success'],['rejected','danger','--ea-danger'],['awaiting_customer','blue','--ea-info'],['confirming','warning','--ea-warning']]) {
        priceState=state;
        await navigate(`/shipments/${slug}`);
        await waitFor(`document.querySelector('.price-state--${tone}')`);
        const matches=await evaluate(`const badge=document.querySelector('.price-state--${tone}'),sample=document.createElement('span');sample.style.color='var(${variable})';document.body.append(sample);const matches=getComputedStyle(badge).color===getComputedStyle(sample).color;sample.remove();return matches;`);
        assert.equal(matches,true, `${state}: colore effettivo del badge`);
        const facts=await evaluate('return Object.fromEntries([...document.querySelectorAll(".price-facts > div")].map(row=>[row.querySelector("dt").textContent,row.querySelector("dd").textContent]));');
        assert.equal(facts['Tariffa prevista'].replace(/\s/g,' '),'5,00 €');
        assert.equal(facts['Prezzo finale concordato'].replace(/\s/g,' '),state === 'agreed' ? '5,00 €' : 'Da confermare', `${state}: prezzo finale`);
        await check('badge '+state,375);
      }
      priceState='agreed';
    });
    await scenario('etichette: controllo inattivo senza ordini, accesso diretto vuoto e stampa multipla filtrata', async () => {
      for (const width of [320,360,375,390,430,768]) {
        await viewport(width); emptyMode = true;
        await navigate('/shipments?q=nessuna-spedizione');
        await waitFor('document.querySelector(".action-print-multiple[aria-disabled=true]")');
        await click('.action-print-multiple');
        await waitFor('[...document.querySelectorAll("[role=status]")].some(node=>node.textContent.includes("Al momento non ci sono ordini da stampare"))');
        assert.ok(await evaluate('return location.pathname === "/shipments";'));
        await check('etichette vuote',width);
      }
      await navigate('/shipments/labels');
      assert.equal(await evaluate('return document.querySelectorAll(".parcel-label").length;'),0);
      emptyMode = false;
      const openPicker = async () => { await navigate('/shipments?q=Caserta'); await click('.action-print-multiple'); await waitFor('document.querySelector("dialog[open] .label-picker")'); };
      const chooseDay = async () => {
        await evaluate('const date=document.querySelector("dialog[open] input[name=print_day]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(date,"2026-10-24");date.dispatchEvent(new Event("input",{bubbles:true}));date.dispatchEvent(new Event("change",{bubbles:true}));');
        await waitFor('!document.querySelector("dialog[open] .label-picker-check .action-search").disabled');
        await click('dialog[open] .label-picker-check .action-search');
        await waitFor('document.querySelector("dialog[open] .label-picker-status").textContent === "2 etichette selezionate su 2 ordini"');
      };
      for (const width of [360,390,768,1440]) {
        await viewport(width); await openPicker();
        const layout = await evaluate(`const dialog=document.querySelector('dialog[open]');const field=[...dialog.querySelectorAll('.field')].find(node=>node.textContent.includes('Oppure scegli'));const search=dialog.querySelector('.label-picker-check .action-search').getBoundingClientRect();const status=dialog.querySelector('.label-picker-status').getBoundingClientRect();const box=dialog.querySelector('.label-picker').getBoundingClientRect();const cancel=dialog.querySelector('.label-picker-cancel');const c=cancel.getBoundingClientRect();return {below:search.top>=field.getBoundingClientRect().bottom-1,above:search.bottom<=status.top+1,right:Math.abs(box.right-search.right)<=24,label:dialog.querySelector('.label-picker-check .action-search').getAttribute('aria-label'),red:getComputedStyle(cancel).color,hit:document.elementFromPoint(c.left+c.width/2,c.top+c.height/2)?.closest('.label-picker-cancel')===cancel};`);
        assert.ok(layout.below && layout.above && layout.right && layout.hit, JSON.stringify({width, layout}));
        assert.equal(layout.label, 'Verifica giornata');
        await chooseDay();
        const cards = await evaluate(`return [...document.querySelectorAll('dialog[open] .label-pick')].map(card=>{const r=card.getBoundingClientRect(),b=card.querySelector('strong').getBoundingClientRect();return {left:b.left-r.left,right:r.right-b.right,overflow:card.scrollWidth>card.clientWidth+1};});`);
        assert.equal(cards.length, 2, 'ogni ordine compare una sola volta');
        assert.ok(cards.every(card => card.left >= 12 && card.right >= 0 && !card.overflow), JSON.stringify({width, cards}));
        await check('selezione etichette giornata', width);
        await click('dialog[open] .label-picker-cancel');
        await waitFor('!document.querySelector("dialog[open]")');
        assert.equal(await evaluate('return location.pathname + location.search;'), '/shipments?q=Caserta');
      }
      await viewport(1440); await openPicker();
      await evaluate(`const select=document.querySelector('dialog[open] .label-picker-select');select.value=${JSON.stringify(slug)};select.dispatchEvent(new Event('change',{bubbles:true}));`);
      await waitFor('document.querySelector("dialog[open] .label-picker-status").textContent === "1 etichetta selezionata"');
      await click('dialog[open] .label-picker-actions > .button:last-child');
      await waitFor('document.querySelectorAll(".label-batch .parcel-label").length===1');
      assert.deepEqual(await evaluate('return new URLSearchParams(location.search).getAll("ids[]");'),[slug]);
      await openPicker(); await chooseDay();
      await click(`dialog[open] .label-pick`);
      await waitFor('document.querySelector("dialog[open] .label-picker-status").textContent === "1 etichetta selezionata su 2 ordini"');
      await click('dialog[open] .label-picker-bulk .button:last-child');
      await waitFor('document.querySelector("dialog[open] .label-picker-status").textContent === "0 etichette selezionate su 2 ordini"');
      await click('dialog[open] .label-picker-bulk .button:first-child');
      await click(`dialog[open] .label-pick`);
      await click('dialog[open] .label-picker-actions > .button:last-child');
      await waitFor('document.querySelectorAll(".label-batch .parcel-label").length===1');
      assert.deepEqual(await evaluate('return new URLSearchParams(location.search).getAll("ids[]");'),[user.slug]);
      await openPicker(); await chooseDay();
      await click('dialog[open] .label-picker-actions > .button.secondary');
      await waitFor('document.querySelectorAll(".label-batch .parcel-label").length===2');
      assert.equal(await evaluate('return new URLSearchParams(location.search).get("day");'), '2026-10-24');
      assert.equal(await evaluate('return new URLSearchParams(location.search).get("q");'), 'Caserta');
      await send('Emulation.setEmulatedMedia',{media:'print'});
      try {
        const pdf=await send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
        const pages=(Buffer.from(pdf.data,'base64').toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
        assert.equal(pages,2,'Due documenti, una pagina per spedizione');
      } finally { await send('Emulation.setEmulatedMedia',{media:''}); }
    });
    await scenario('etichetta: prezzo centrato, percorso in evidenza e PDF A6/A4 senza pagine aggiuntive', async () => {
      for (const width of [320,768,1440]) {
        await viewport(width); await navigate(`/shipments/${slug}/label`);
        const style=await evaluate('const total=document.querySelector(".label-total"),price=total.querySelector("strong");const r=total.getBoundingClientRect(),p=price.getBoundingClientRect();return {center:Math.abs((r.left+r.right-p.left-p.right)/2),route:parseFloat(getComputedStyle(document.querySelector(".label-route dd")).fontSize),name:parseFloat(getComputedStyle(document.querySelector(".label-person dd")).fontSize)};');
        assert.ok(style.center<=1 && style.route>style.name,JSON.stringify({width,style}));
        await check('/label',width);
      }
      for (const format of ['a6','a4']) {
        await evaluate(`const select=document.querySelector('.print-toolbar select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(select,'${format}');select.dispatchEvent(new Event('change',{bubbles:true}));`);
        await waitFor(`document.querySelector('.parcel-label.document-${format}')`);
        await send('Emulation.setEmulatedMedia',{media:'print'});
        try {
          const pdf=await send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true,displayHeaderFooter:false});
          const contents=Buffer.from(pdf.data,'base64');
          const pages=(contents.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length;
          if(process.env.EA_PORTAL_SCREENSHOT_DIR) writeFileSync(join(process.env.EA_PORTAL_SCREENSHOT_DIR,`label-${format}.pdf`),contents);
          assert.equal(pages,1,`${format}: one complete printed document`);
        } finally { await send('Emulation.setEmulatedMedia',{media:''}); }
      }
    });
    await scenario('menu raggiungibile e focus contenuto anche a 767px', async () => {
      await viewport(767); await navigate('/profile');
      await evaluate('document.querySelector(".menu-toggle").click();');
      assert.equal(await evaluate('return document.querySelector(".sidebar").getAttribute("aria-modal");'), 'true');
      assert.equal(await evaluate('return document.querySelector(".workspace").inert;'), true);
      await evaluate('document.querySelector(".sidebar-close").click();');
      assert.equal(await evaluate('return document.querySelector(".workspace").inert;'), false);
    });
    await scenario('titolo scorre, navigazione resta raggiungibile e caricamento è annunciato', async () => {
      await viewport(320); await navigate('/pickups/new');
      await evaluate('window.scrollTo(0,600);');
      assert.ok(await evaluate('return document.querySelector(".page-heading").getBoundingClientRect().bottom;') < 0);
      assert.equal(await evaluate('return getComputedStyle(document.querySelector(".portal-mobile-nav")).position;'), 'fixed');
      loadingMode = true;
      await send('Page.navigate', { url: origin + '/shipments' });
      await waitFor('document.querySelector(".orders-register .skeletons[role=status]")');
      assert.equal(await evaluate('return document.querySelector(".orders-register .skeletons").getAttribute("aria-label");'), 'Caricamento in corso');
      await waitFor('document.querySelectorAll(".shipment-card").length === 2');
      loadingMode = false;
    });
    await scenario('stati vuoti ed errore conservano navigazione e possibilità di riprovare', async () => {
      emptyMode = true;
      for (const path of ['/shipments?status=delivered', '/rates', '/pending', '/notifications']) { await navigate(path); assert.ok(await evaluate('return !!document.querySelector(".empty");')); await check(path, 767); }
      for (const path of ['/shipments', '/dashboard']) {
        if (path === '/dashboard') dashboardEmpty = true;
        await navigate(path);
        assert.equal(await evaluate('return document.querySelector(".first-shipment .first-shipment-action")?.getAttribute("href");'), '/pickups/new', path);
        await check(path, 390);
      }
      dashboardEmpty = false;
      emptyMode = false; errorMode = true; await navigate('/shipments');
      assert.ok(await evaluate('return !!document.querySelector("[role=alert]");'));
      errorMode = false; await evaluate('[...document.querySelectorAll("button")].find(n=>n.textContent==="Riprova").click();');
      await waitFor('document.querySelectorAll(".shipment-card").length === 2');
    });
    await scenario('aggiornamenti della stessa spedizione: card separate, bordi completi e contenuto leggibile', async () => {
      for (const width of [320, 390, 768, 1440]) {
        await viewport(width); await navigate('/notifications');
        await evaluate('document.querySelector(".notification-group > summary").click();');
        await waitFor('document.querySelectorAll(".notification-event").length === 3');
        for (const theme of ['light', 'dark']) {
          await evaluate(`document.documentElement.dataset.eaTheme = '${theme}';`);
          const cards = await evaluate(`const history=document.querySelector('.notification-history'),summary=document.querySelector('.notification-group > summary').getBoundingClientRect(),events=[...history.querySelectorAll('.notification-event')];return events.map((node,index)=>{const rect=node.getBoundingClientRect(),style=getComputedStyle(node),previous=index?events[index-1].getBoundingClientRect():summary;return {gap:rect.top-previous.bottom,borders:['Top','Right','Bottom','Left'].map(side=>parseFloat(style['border'+side+'Width'])),padding:['Top','Right','Bottom','Left'].map(side=>parseFloat(style['padding'+side])),outside:[...node.children].some(child=>{const bounds=child.getBoundingClientRect();return bounds.left<rect.left+8||bounds.right>rect.right-8||bounds.top<rect.top+8||bounds.bottom>rect.bottom-8;}),background:style.backgroundColor};});`);
          assert.ok(cards.every(card => card.gap >= 12), JSON.stringify({width,theme,cards}));
          assert.ok(cards.every(card => card.borders.every(border => border >= 1) && card.padding.every(padding => padding >= 12) && !card.outside), JSON.stringify({width,theme,cards}));
          assert.notEqual(cards[0].background, cards[1].background, `${theme}: aggiornamenti non letti distinguibili`);
          await check('/notifications expanded', width);
          if (process.env.EA_PORTAL_SCREENSHOT_DIR && [320, 1440].includes(width)) {
            const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
            writeFileSync(join(process.env.EA_PORTAL_SCREENSHOT_DIR, `notifications-${width}-${theme}.png`), Buffer.from(shot.data, 'base64'));
          }
        }
        await evaluate(`document.documentElement.dataset.eaTheme = 'light';document.querySelector('.notification-history .pagination button[aria-label="Pagina successiva"]').click();`);
        await waitFor('document.querySelector(".notification-history .pagination span")?.textContent.includes("2 / 2")');
        await evaluate('document.querySelector(".notification-group > summary").click();');
        await waitFor('!document.querySelector(".notification-history")');
      }
    });
    await scenario('cronologia pagamenti leggibile', async () => {
      await viewport(320);
      await navigate(`/pending/${slug}`);
      assert.match(await evaluate('return document.querySelector(".settlement-row").textContent;'), /50,00/);
    });
    await scenario('listini: cambio pagina scorre ai risultati e conserva filtri senza ricaricare', async () => {
      ratesPaginationMode = true;
      try {
        for (const width of [375,1440]) {
          await viewport(width); await navigate('/rates?q=Caserta&shipping_type=regional&area=Campania');
          await waitFor('document.querySelectorAll(".rate-card").length === 18');
          await evaluate('window.__ratesDocument=document;document.querySelector(".pagination").scrollIntoView({block:"end"});');
          assert.ok(await evaluate('return window.scrollY;') > 200);
          await evaluate(`document.querySelector('button[aria-label="Pagina successiva"]').click();`);
          await waitFor('document.querySelector(".pagination span")?.textContent.includes("2 / 2")');
          await waitFor('document.querySelector(".rate-card").getBoundingClientRect().top >= 0 && document.querySelector(".rate-card").getBoundingClientRect().top < innerHeight');
          assert.equal(await evaluate('return document === window.__ratesDocument;'), true);
          assert.deepEqual(rateRequests.at(-1),{q:'Caserta',shipping_type:'regional',area:'Campania',page:'2'});
          await evaluate('document.querySelector(".rate-card:nth-child(12)").scrollIntoView({block:"start"});window.__rateScroll=scrollY;window.dispatchEvent(new CustomEvent("ea:workspace-updated",{detail:{}}));');
          await waitFor('!document.querySelector(".skeletons")');
          assert.ok(await evaluate('return Math.abs(scrollY-window.__rateScroll);') < 2);
          await check('/rates page2',width);
        }
      } finally { ratesPaginationMode = false; }
    });
    await scenario('ritiro: orario automatico, scelta manuale, data futura e mezzanotte', async () => {
      authenticated = true;
      bookingNow = '2026-11-04T10:35:20+01:00';
      try {
        await viewport(390); await navigate('/pickups/new');
        await waitFor('document.querySelector("input[name=pickup_from]").value === "10:37"');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_date]").value;'),'2026-11-04');
        assert.match(await evaluate('return document.querySelector("input[name=pickup_from]").closest(".field").textContent;'),/minuto/);
        bookingNow = '2026-11-04T10:45:20+01:00';
        await evaluate('window.dispatchEvent(new Event("focus"));');
        await waitFor('document.querySelector("input[name=pickup_from]").value === "10:47"');
        await fillInputs({pickup_from:'12:00',pickup_to:'13:00'});
        bookingNow = '2026-11-04T11:00:20+01:00';
        await evaluate('window.dispatchEvent(new Event("focus"));');
        await waitFor('document.querySelector("input[name=pickup_from]").min === "11:02"');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_from]").value;'),'12:00');
        bookingNow = '2026-11-04T12:00:20+01:00';
        await evaluate('window.dispatchEvent(new Event("focus"));');
        await waitFor('!document.querySelector("input[name=pickup_from]").validity.valid');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_from]").value;'),'12:00');
        await fillInputs({pickup_date:'2026-11-05',pickup_from:'09:00',pickup_to:'10:00'});
        await waitFor('document.querySelector("input[name=pickup_from]").validity.valid');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_from]").min;'),'');
        await fillInputs({pickup_to:'08:00'});
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_to]").validity.valid;'),false);
        bookingNow = '2026-11-04T23:58:20+01:00';
        await navigate('/pickups/new');
        await waitFor('document.querySelector("input[name=pickup_date]").value === "2026-11-05"');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_from]").value;'),'00:00');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_to]").validity.valid;'),true);
        await check('/pickup midnight',390);
      } finally { bookingNow = null; }
    });
    await scenario('checkout: riepilogo, ritorno con dati preservati e conferma singola con scelta indirizzo', async () => {
      const fillBooking = async () => {
        await evaluate(`const values=${JSON.stringify({...order, parcel_value: '125.00', pickup_date: new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Rome',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(Date.now()+86400000))})}; const form=document.querySelector('.booking-form'); for(const [name,value] of Object.entries(values)){ const input=form.elements.namedItem(name);if(!input || !['INPUT','TEXTAREA'].includes(input.tagName))continue; const prototype=input.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype,'value').set.call(input,String(value));input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true})); }`);
        await evaluate('document.querySelector(".booking-review-button").click();');
        await waitFor('document.querySelector(".checkout-v2")');
      };
      await viewport(390); await navigate('/pickups/new'); await fillBooking();
      assert.equal(writes.filter(write=>write.path.endsWith('/checkout')).at(-1).data.category,'custom');
      await evaluate('document.querySelector(".checkout-actions .button-back").click();');
      const contentField = await evaluate('const input=document.querySelector("input[name=content_description]");return {count:document.querySelectorAll(".booking-content input:not([type=hidden])").length,suggestions:[...input.list.options].map(option=>option.value),labels:[...document.querySelectorAll(".booking-content label")].map(label=>label.textContent)};');
      assert.equal(contentField.count,1);
      assert.ok(contentField.suggestions.includes('Abbigliamento'));
      assert.ok(!contentField.labels.includes('Contenuto del pacco'));
      await fillInputs({content_description:'H.a.s.h.i.s.h'});
      await waitFor('document.querySelector("input[name=content_description]").getAttribute("aria-invalid") === "true"');
      const beforeInvalid = writes.filter(write=>write.path.endsWith('/checkout')).length;
      await evaluate('document.querySelector(".booking-form").requestSubmit();');
      assert.equal(writes.filter(write=>write.path.endsWith('/checkout')).length,beforeInvalid);
      assert.equal(await evaluate('return document.querySelector("input[name=content_description]").value;'),'H.a.s.h.i.s.h');
      await fillInputs({content_description:'Ricambi per elettrodomestici'});
      contentError = true;
      try {
        await evaluate('document.querySelector(".booking-form").requestSubmit();');
        await waitFor('document.querySelector("input[name=content_description]").getAttribute("aria-invalid") === "true"');
        assert.equal(writes.filter(write=>write.path.endsWith('/checkout')).length,beforeInvalid+1);
        assert.equal(await evaluate('return document.querySelector("input[name=recipient_name]").value;'),order.recipient_name);
      } finally { contentError = false; }
      await useTextPicker('content_description','Abbigliamento',true);
      await evaluate('document.querySelector(".booking-form").requestSubmit();');
      await waitFor('document.querySelector(".checkout-v2")');
      const suggested = writes.filter(write=>write.path.endsWith('/checkout')).at(-1).data;
      assert.equal(suggested.category,'clothing');
      assert.equal(suggested.content_description,'');
      const historicalBusiness = user.business_type;
      try {
        user.business_type = 'cocaina';
        await navigate('/pickups/new'); await fillBooking();
        assert.equal(await evaluate('return document.querySelector("input[name=business_type]").readOnly;'),true);
        assert.ok(await evaluate('return !!document.querySelector(".checkout-v2");'));
      } finally { user.business_type = historicalBusiness; }
      for (const width of [320, 768, 1440]) {
        await viewport(width); await navigate('/pickups/new'); await fillBooking();
        await check('/checkout', width);
        const actions = await evaluate('const back=document.querySelector(".checkout-actions .button-back").getBoundingClientRect(),confirm=document.querySelector(".checkout-continue").getBoundingClientRect();return {back:{left:back.left,right:back.right,top:back.top},confirm:{left:confirm.left,right:confirm.right,top:confirm.top}};');
        assert.ok(actions.back.right<=actions.confirm.left && Math.abs(actions.back.top-actions.confirm.top)<1,JSON.stringify({width,actions}));
        const confirmButton = await evaluate('const bar=document.querySelector(".checkout-actions"),button=document.querySelector(".checkout-continue"),b=bar.getBoundingClientRect(),c=button.getBoundingClientRect();return {text:button.textContent.trim(),label:button.getAttribute("aria-label"),icon:!!button.querySelector(".bi-check2"),rightEdge:Math.abs(b.right-c.right)<=1,round:Math.abs(c.width-c.height)<=1&&c.width>=44};');
        assert.ok(confirmButton.text === '' && confirmButton.label === 'Conferma ordine' && confirmButton.icon && confirmButton.rightEdge && confirmButton.round, JSON.stringify({width,confirmButton}));
        assert.match(await evaluate('return document.querySelector(".checkout-addresses").textContent;'), /Napoli.*Caserta/);
        assert.match(await evaluate('return document.querySelector(".checkout-total").textContent;'), /130,00/);
        assert.equal(await evaluate('return !!document.querySelector(".booking-form input[name=sender_type],.booking-form select[name=sender_type]");'), false);
        const backColor = await evaluate('return getComputedStyle(document.querySelector(".button-back")).backgroundColor;');
        assert.equal(backColor, 'rgb(230, 162, 61)');
        assert.equal(await evaluate('return getComputedStyle(document.querySelector(".checkout-continue")).backgroundColor;'), 'rgb(25, 102, 79)');
        if (process.env.EA_PORTAL_SCREENSHOT_DIR) { const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true}); writeFileSync(join(process.env.EA_PORTAL_SCREENSHOT_DIR,`checkout-${width}.png`),Buffer.from(shot.data,'base64')); }
        await evaluate('document.querySelector(".checkout-actions .button-back").click();');
        await waitFor('!document.querySelector(".checkout-v2")');
        assert.equal(await evaluate('return document.querySelector("input[name=pickup_address]").value;'), order.pickup_address);
        assert.equal(await evaluate('return document.querySelector("input[name=recipient_name]").value;'), order.recipient_name);
      }
      await evaluate('document.querySelector(".booking-review-button").click();');
      await waitFor('document.querySelector(".checkout-v2")');
      const before = writes.filter(write => write.path === '/orders').length;
      await evaluate('document.querySelector(".checkout-continue").click();document.querySelector(".checkout-continue").click();');
      await waitFor('document.querySelector(".ea-modal[open] .save-pickup-prompt")');
      assert.equal(writes.filter(write => write.path === '/orders').length, before + 1);
      assert.equal(await evaluate('return document.querySelector(".ea-modal[open]").getBoundingClientRect().width > 0;'), true);
      await evaluate('[...document.querySelectorAll(".ea-modal[open] button")].find(node=>node.textContent.includes("Continua senza salvare")).click();');
      await waitFor(`location.pathname === '/pickups/${slug}'`);
      assert.equal(savedAddress, null);
      await navigate('/pickups/new'); await fillBooking();
      await evaluate('document.querySelector(".checkout-continue").click();');
      await waitFor('document.querySelector(".ea-modal[open] .save-pickup-confirm")');
      await evaluate('document.querySelector(".ea-modal[open] .save-pickup-confirm").click();');
      await waitFor(`location.pathname === '/pickups/${slug}'`);
      const savedWrite = writes.filter(write => write.path === '/sender-address').at(-1).data;
      assert.deepEqual(Object.keys(savedWrite).sort(), ['pickup_address','pickup_city','pickup_postal_code','pickup_street_number','version']);
      assert.equal(savedWrite.pickup_address, order.pickup_address);
      await navigate('/pickups/new');
      await waitFor(`document.querySelector('input[name=pickup_address]').value === ${JSON.stringify(order.pickup_address)}`);
      assert.equal(await evaluate('return document.querySelector("input[name=recipient_name]").value;'), '');
      assert.equal(await evaluate('return document.querySelector("input[name=delivery_address]").value;'), '');
      await fillBooking();
      await evaluate('document.querySelector(".checkout-continue").click();');
      await waitFor(`location.pathname === '/pickups/${slug}'`);
      assert.equal(await evaluate('return !!document.querySelector(".ea-modal[open]");'), false);
      savedAddress = null;
      await navigate('/pickups/new'); await fillBooking(); confirmationStatus = 422;
      await evaluate('document.querySelector(".checkout-continue").click();');
      await waitFor('!document.querySelector(".checkout-v2") && document.querySelector("input[name=pickup_date]").getAttribute("aria-invalid") === "true"');
      assert.match(await evaluate('return document.querySelector("input[name=pickup_date]").closest(".field").textContent;'), /data non è più disponibile/);
      await waitFor('document.activeElement === document.querySelector("input[name=pickup_date]").nextElementSibling');
      assert.equal(await evaluate('return !!document.querySelector(".ea-modal[open]");'), false);
      assert.equal(savedAddress, null); confirmationStatus = 0;
      await navigate('/pickups/new'); await fillBooking(); confirmationStatus = 409;
      await evaluate('document.querySelector(".checkout-continue").click();');
      await waitFor('document.querySelector(".checkout-v2 [role=alert]")');
      assert.equal(await evaluate('return document.querySelector(".checkout-continue").disabled;'), true);
      await evaluate('document.querySelector(".checkout-actions .button-back").click();');
      await waitFor('!document.querySelector(".checkout-v2")'); confirmationStatus = 0;
      assert.equal(await evaluate('return document.querySelector("input[name=pickup_address]").value;'), order.pickup_address);
      await evaluate('document.querySelector(".booking-review-button").click();');
      await waitFor('document.querySelector(".checkout-v2")');
      failAddressSave = true;
      const confirmedBefore = writes.filter(write => write.path === '/orders').length;
      await evaluate('document.querySelector(".checkout-continue").click();');
      await waitFor('document.querySelector(".ea-modal[open] .save-pickup-confirm")');
      await evaluate('document.querySelector(".ea-modal[open] .save-pickup-confirm").click();');
      await waitFor('document.querySelector(".ea-modal[open] [role=alert]")');
      assert.match(await evaluate('return document.querySelector(".ea-modal[open]").textContent;'), /ordine è confermato/i);
      assert.equal(await evaluate('return document.querySelector(".ea-modal[open] .save-pickup-confirm").disabled;'), true);
      await evaluate('[...document.querySelectorAll(".ea-modal[open] button")].find(node=>node.textContent.includes("Continua senza salvare")).click();');
      await waitFor(`location.pathname === '/pickups/${slug}'`);
      assert.equal(writes.filter(write => write.path === '/orders').length, confirmedBefore + 1);
      assert.equal(savedAddress, null); failAddressSave = false;
    });
    await scenario('privacy pubblica, preferenze sul server e ripristino senza perdere la sessione', async () => {
      await viewport(390); await navigate('/dashboard');
      await evaluate('document.querySelector(".theme-toggle").click();');
      await waitFor('document.documentElement.dataset.eaTheme === "dark"');
      assert.equal(user.portal_preferences.theme, 'dark');
      assert.equal(writes.filter(write => write.path === '/display-preferences').at(-1).data.theme, 'dark');
      await evaluate('document.querySelector(".sound-toggle").click();');
      await waitFor('document.querySelector(".sound-toggle").getAttribute("aria-pressed") === "true"');
      assert.equal(user.portal_preferences.notification_sound, true);
      await navigate('/dashboard');
      assert.equal(await evaluate('return document.documentElement.dataset.eaTheme;'), 'dark');
      await waitFor('document.querySelector(".sound-toggle").getAttribute("aria-pressed") === "true"');
      assert.equal(await evaluate('return localStorage.getItem("ea:theme");'), null);
      await navigate('/cookies');
      await waitFor('document.querySelector("#preferenze button")');
      await evaluate('localStorage.setItem("ea:notification-seen:customer:test", "opaque-identifiers");');
      const logoutBefore = writes.filter(write => write.path === '/auth/logout').length;
      await evaluate('document.querySelector("#preferenze button").click();');
      await waitFor('document.querySelector("#preferenze [role=status]")');
      assert.deepEqual(user.portal_preferences, {theme:'light',notification_sound:false});
      assert.equal(await evaluate('return document.documentElement.dataset.eaTheme;'), 'light');
      assert.equal(await evaluate('return localStorage.getItem("ea:notification-seen:customer:test");'), null);
      assert.equal(writes.filter(write => write.path === '/auth/logout').length, logoutBefore);
      await navigate('/dashboard');
      assert.equal(await evaluate('return location.pathname;'), '/dashboard');
      assert.equal(await evaluate('return document.querySelector(".sound-toggle").getAttribute("aria-pressed");'), 'false');
      authenticated = false;
      for (const width of [320,768,1440]) {
        await viewport(width); await navigate('/cookies');
        await waitFor('document.querySelector("#preferenze button")');
        await check('/cookies', width);
        assert.equal(await evaluate('return location.pathname;'), '/cookies');
        assert.equal(await evaluate(`return !!document.querySelector('#tecnici, a[href="#tecnici"], .privacy-table-wrap');`), false);
        assert.match(await evaluate('return document.querySelector(".privacy-updated").textContent;'), /fase di test/); assert.doesNotMatch(await evaluate('return document.querySelector(".privacy-content").textContent;'), /da fornire|produzione|verifica legale/);
        assert.equal(await evaluate('return !!document.querySelector("dialog[open],[role=dialog],input[type=checkbox]");'), false);
        assert.ok(await evaluate(`return !!document.querySelector('a[href="/privacy"]');`));
        const scripts = await evaluate('return [...document.scripts].filter(node=>node.src).map(node=>new URL(node.src).origin);');
        assert.ok(scripts.every(scriptOrigin => scriptOrigin === origin));
        await navigate('/privacy'); await waitFor('document.querySelector(".privacy-toc")'); await check('/privacy',width);
        assert.match(await evaluate('return document.querySelector(".privacy-content").textContent;'), /non equivale alla firma/);
      }
      authenticated = true;
    });
    await scenario('accesso e registrazione offrono il recupero password senza esporre token', async () => {
      authenticated = false;
      for (const width of [320, 390, 768, 1440]) { await viewport(width); for (const path of ['/login', '/register']) { await navigate(path); await check(path, width); if (process.env.EA_PORTAL_SCREENSHOT_DIR) { const shot=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});writeFileSync(join(process.env.EA_PORTAL_SCREENSHOT_DIR,`${path.slice(1)}-${width}.png`),Buffer.from(shot.data,'base64')); } assert.equal(await evaluate('return !!document.querySelector("input[name=token]");'), false); if (path === '/login') assert.equal(await evaluate('return document.querySelector("a[href=\\"/forgot-password\\"]")?.textContent;'), 'Password dimenticata?'); } }
      assert.equal(writes.some(write => /password\/(forgot|reset)/.test(write.path)), false);
      const privacyLinks=await evaluate('const nav=document.querySelector(".privacy-links");return {display:getComputedStyle(nav).display,gap:getComputedStyle(nav).columnGap};');
      assert.equal(privacyLinks.display,'flex');
      assert.ok(parseFloat(privacyLinks.gap)>=16);
    });
    await scenario('accesso da un nuovo dispositivo: codice OTP richiesto prima della dashboard', async () => {
      authenticated = false;
      try {
        for (const width of [320, 390, 768, 1440]) {
          authenticated = false; otpPending = false;
          await viewport(width); await navigate('/login');
          await fillInputs({ email: 'cliente@example.test', password: 'password-valida' });
          await evaluate('document.querySelector(".auth-form form").requestSubmit();');
          await waitFor('location.pathname === "/verify-access" && document.querySelector("[data-otp-verification] input[name=code]")');
          assert.equal(authenticated, false);
          await check('/verify-access', width);
          assert.match(await evaluate('return document.querySelector(".auth-form").textContent;'), /c•••@example\.test/);
          assert.equal(await evaluate('return document.querySelector("[data-otp-verification] input[name=code]").autocomplete;'), 'one-time-code');
          assert.equal(await evaluate('return document.querySelector("[data-otp-verification] button[type=button]").disabled;'), true, 'il reinvio attende il primo intervallo');
          const verifications = () => writes.filter(write => write.path === '/auth/otp/verify').length;
          const before = verifications();
          await fillInputs({ code: '12' });
          await evaluate('document.querySelector("[data-otp-verification]").requestSubmit();');
          await waitFor('document.querySelector("input[name=code]").getAttribute("aria-invalid") === "true"');
          assert.equal(verifications(), before, 'un codice incompleto non arriva al server');
          await fillInputs({ code: '000000' });
          await evaluate('document.querySelector("[data-otp-verification]").requestSubmit();');
          await waitFor('document.querySelector(".auth-form [role=alert]")?.textContent.includes("Codice non corretto")');
          assert.equal(await evaluate('return location.pathname;'), '/verify-access');
          await fillInputs({ code: '123456' });
          await evaluate('document.querySelector("[data-otp-verification]").requestSubmit();');
          await waitFor('location.pathname === "/dashboard"');
          assert.equal(authenticated, true);
        }
        authenticated = false; otpPending = false;
        await navigate('/verify-access');
        await waitFor('location.pathname === "/login" && document.querySelector(".auth-form").textContent.includes("Accedi di nuovo")');
      } finally { authenticated = true; otpPending = false; }
    });
    await scenario('beta: condizioni pubbliche, fascia nel portale e tariffe indicative', async () => {
      authenticated = false;
      await viewport(390); await navigate('/login');
      assert.ok(await evaluate('return !!document.querySelector("[data-beta-banner]");'), 'banner beta nel login');
      await navigate('/condizioni-beta');
      await waitFor('document.querySelectorAll(".beta-terms li").length === 2');
      await check('/condizioni-beta', 390);
      authenticated = true;
      for (const width of [375, 1440]) {
        await viewport(width); await navigate('/rates');
        await waitFor('document.querySelector("[data-beta-strip]") && document.querySelector("[data-indicative-price]")');
        assert.match(await evaluate('return document.querySelector("[data-indicative-price]").textContent;'), /Tariffa indicativa/);
        assert.ok(await evaluate('return document.documentElement.scrollWidth <= innerWidth + 1;'), `beta strip overflow ${width}`);
      }
    });
    await scenario('password dimenticata: richiesta generica, link letto dal frammento e rimosso dalla barra', async () => {
      authenticated = false;
      try {
        for (const width of [320, 390, 768, 1440]) {
          await viewport(width); await navigate('/forgot-password');
          await check('/forgot-password', width);
          await fillInputs({ email: 'Cliente@Example.test ' });
          await evaluate('document.querySelector("[data-password-recovery]").requestSubmit();');
          await waitFor('document.querySelector(".auth-form [role=status], .auth-form .alert")?.textContent.includes("15 minuti")');
          assert.equal(writes.filter(write => write.path === '/auth/password/forgot').at(-1).data.email, 'cliente@example.test');
          await navigate('/reset-password#token=valid-token&email=cliente%40example.test');
          await waitFor('document.querySelector("[data-password-reset]")');
          assert.equal(await evaluate('return location.hash;'), '', 'il token non resta nella barra degli indirizzi');
          assert.match(await evaluate('return document.querySelector(".auth-form").textContent;'), /cliente@example\.test/);
          await check('/reset-password', width);
          await fillInputs({ password: 'NuovaPasswordSicura1', password_confirmation: 'NuovaPasswordSicura1' });
          await evaluate('document.querySelector("[data-password-reset]").requestSubmit();');
          await waitFor('location.pathname === "/login" && document.querySelector(".auth-form").textContent.includes("Password reimpostata")');
          const reset = writes.filter(write => write.path === '/auth/password/reset').at(-1).data;
          assert.equal(reset.token, 'valid-token'); assert.equal(reset.email, 'cliente@example.test');
        }
        await navigate('/reset-password#token=expired&email=cliente%40example.test');
        await fillInputs({ password: 'NuovaPasswordSicura1', password_confirmation: 'NuovaPasswordSicura1' });
        await evaluate('document.querySelector("[data-password-reset]").requestSubmit();');
        await waitFor('document.querySelector(".auth-form [role=alert]")?.textContent.includes("non è valido o è scaduto")');
        assert.ok(await evaluate('return !!document.querySelector(".auth-form a[href=\\"/forgot-password\\"]");'));
        await navigate('/reset-password');
        await waitFor('document.querySelector(".auth-form h2")?.textContent === "Link non valido"');
      } finally { authenticated = true; }
    });
    await scenario('registrazione: opzioni uniformi e validazione accessibile senza perdere i dati', async () => {
      authenticated = false;
      for (const width of [320,390,768,1440]) {
        await viewport(width); await navigate('/register');
        const options = await evaluate('return [...document.querySelectorAll(".sender-selector label")].map(node=>{const r=node.getBoundingClientRect(),s=getComputedStyle(node);return {width:r.width,height:r.height,padding:s.padding,border:s.borderRadius};});');
        assert.equal(options.length,3);
        assert.ok(options.every(option=>Math.abs(option.width-options[0].width)<1 && option.padding===options[0].padding && option.border===options[0].border && option.height>=44),JSON.stringify({width,options}));
        const gap = await evaluate('const field=document.querySelector(".field"),label=field.querySelector("label").getBoundingClientRect(),input=field.querySelector("input").getBoundingClientRect();return input.top-label.bottom;');
        assert.ok(gap>=3 && gap<=8,`registration label gap ${gap}`);
        const picker = await evaluate('const field=document.querySelector("input[name=business_type]").closest(".field"),r=field.querySelector(".ea-picker-trigger").getBoundingClientRect();return {width:r.width,field:field.getBoundingClientRect().width,height:r.height};');
        assert.ok(Math.abs(picker.width-picker.field)<1 && picker.height>=44,JSON.stringify(picker));
        await check('/register',width);
      }
      assert.ok(await evaluate('return !!document.querySelector("[data-beta-banner]") && document.querySelector("[data-beta-banner] a[href=\\"/condizioni-beta\\"]") !== null;'), 'banner beta in registrazione');
      assert.deepEqual(await evaluate('return [...document.querySelectorAll(".consent input[type=checkbox]")].map(input=>[input.name,input.required]);'), [['privacy_acknowledged',true],['beta_terms_accepted',true]]);
      assert.ok(await evaluate('return !!document.querySelector(".consent a[href=\\"/privacy\\"]") && !!document.querySelector(".consent a[href=\\"/condizioni-beta\\"]");'));
      await fillInputs({name:'Negozio dimostrativo',email:'registrazione@example.test',password:'UnaPasswordDiProva123!',password_confirmation:'UnaPasswordDiProva123!'});
      await evaluate('document.querySelectorAll(".consent input[type=checkbox]").forEach(input=>{if(!input.checked)input.click();});');
      await useTextPicker('business_type','C0.C4.1.N4');
      await waitFor('document.querySelector("input[name=business_type]").getAttribute("aria-invalid") === "true"');
      const before = writes.filter(write=>write.path==='/auth/register').length;
      await evaluate('document.querySelector(".auth-form form").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));');
      await waitFor('document.querySelector("input[name=business_type]").getAttribute("aria-invalid") === "true"');
      assert.equal(writes.filter(write=>write.path==='/auth/register').length,before);
      assert.equal(await evaluate('return document.querySelector("input[name=business_type]").value;'),'C0.C4.1.N4');
      const error = await evaluate('const input=document.querySelector("input[name=business_type]");return input.getAttribute("aria-describedby").split(" ").map(id=>document.getElementById(id)?.textContent).join(" ");');
      assert.match(error,/termini non consentiti/);
      await useTextPicker('business_type','Fiorista',true);
      await fillInputs({name:'C@ZZ0'});
      await evaluate('document.querySelector(".auth-form form").requestSubmit();');
      await waitFor('document.querySelector("input[name=name]").getAttribute("aria-invalid") === "true"');
      assert.equal(writes.filter(write=>write.path==='/auth/register').length,before);
      await fillInputs({name:'  Cafe\u0301\u00a0 e   Artigianato  '});
      registrationError = true;
      try {
        await evaluate('document.querySelector(".auth-form form").requestSubmit();');
        await waitFor('document.querySelector("input[name=business_type]").getAttribute("aria-invalid") === "true"');
        assert.equal(writes.filter(write=>write.path==='/auth/register').length,before+1);
        assert.equal(writes.filter(write=>write.path==='/auth/register').at(-1).data.name,'Café e Artigianato');
        assert.equal(await evaluate('return document.querySelector("input[name=business_type]").value;'),'Fiorista');
        assert.equal(await evaluate('return document.querySelector("input[name=email]").value;'),'registrazione@example.test');
        await evaluate('document.querySelector("input[value=private]").click();');
        assert.doesNotMatch(await evaluate('return document.querySelector(".sender-fields").textContent;'), /mittente/i);
        assert.deepEqual(await evaluate('return [...document.querySelectorAll(".sender-fields input[autocomplete]")].map(input => [input.name, input.autocomplete, input.required]);'), [
          ['first_name', 'given-name', true], ['last_name', 'family-name', true],
        ]);
        await fillInputs({first_name:' Anna  Maria ',last_name:' De  Luca '});
        registrationError = false;
        await evaluate('document.querySelector(".auth-form form").requestSubmit();');
        await waitFor('!document.querySelector("input[name=first_name]")');
        const registration = writes.filter(write => write.path === '/auth/register').at(-1).data;
        assert.equal(registration.first_name, 'Anna Maria');
        assert.equal(registration.last_name, 'De Luca');
        assert.equal(registration.sender_type, 'private');
        assert.equal(Object.hasOwn(registration, 'name'), false);
      } finally { registrationError = false; authenticated = true; }
    });
    await scenario('cambio password: errore conserva il profilo, successo richiede un nuovo accesso', async () => {
      try {
        for (const width of [390, 1440]) {
          authenticated = true;
          await viewport(width); await navigate('/profile');
          await evaluate(`const values={current_password:'wrong-password',password:'NuovaPasswordDiProva123!',password_confirmation:'NuovaPasswordDiProva123!'};for(const [name,value] of Object.entries(values)){const input=document.querySelector('#profile-security [name="'+name+'"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));}`);
          await evaluate('document.querySelector("#profile-security").requestSubmit();');
          await waitFor('document.querySelector("#profile-security [aria-invalid=true]")');
          assert.equal(await evaluate('return location.pathname;'), '/profile');
          assert.equal(authenticated, true);
          await evaluate(`const input=document.querySelector('#profile-security [name="current_password"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'password');input.dispatchEvent(new Event('input',{bubbles:true}));`);
          await evaluate('document.querySelector("#profile-security").requestSubmit();');
          await waitFor('location.pathname === "/login" && document.querySelector(".auth-form")');
          assert.equal(authenticated, false);
          await navigate('/profile');
          assert.equal(await evaluate('return location.pathname;'), '/login');
        }
      } finally { authenticated = true; }
    });
    if (process.env.EA_PORTAL_SCREENSHOT_DIR) {
      authenticated = true;
      for (const [width, path, label] of [375,768,1024,1440].flatMap(width=>[['/dashboard','dashboard'],['/statistics','statistics'],['/pending','pending'],['/profile','profile'],['/rates','rates']].map(([path,label])=>[width,path,`${label}-${width}`]))) { await viewport(width); await navigate(path); const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }); writeFileSync(join(process.env.EA_PORTAL_SCREENSHOT_DIR, `${label}.png`), Buffer.from(shot.data, 'base64')); }
      for (const width of [375,768,1024,1440]) {
        await viewport(width); await navigate('/dashboard');
        if (width < 992) {
          await evaluate('document.querySelector(".menu-toggle").click();');
          await waitFor('document.activeElement === document.querySelector(".sidebar-close")');
        }
        const shot = await send('Page.captureScreenshot', { format:'png', captureBeyondViewport:false });
        writeFileSync(join(process.env.EA_PORTAL_SCREENSHOT_DIR, `sidebar-${width}.png`), Buffer.from(shot.data,'base64'));
      }
    }
    assert.deepEqual(browserErrors, [], 'Nessuna eccezione JavaScript durante navigazione e interazioni');
  } finally {
    socket?.close(); browser?.kill(); await new Promise(resolve => server.close(resolve));
    rmSync(temporary, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
