// Run: npm run demo      sample data, no account, no keys
//      npm run sandbox   your own Stripe sandbox (copy .env.example to .env first)
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import Stripe from 'stripe';
import {createProgram} from './program.mjs';
import {createStore} from './store.mjs';
import {createSim} from './sim.mjs';
import {customerView} from './offers.mjs';
import {optOutToken, readOptOutToken} from './optout.mjs';

const CSP = "default-src 'self'; script-src 'self' https://connect-js.stripe.com https://js.stripe.com; frame-src https://connect-js.stripe.com https://js.stripe.com; img-src 'self' data: https://*.stripe.com; style-src 'self' 'sha256-0hAheEzaMe6uXIKV4EehS9pU1am1lj/KnnzrOYqckXk='; connect-src 'self' https://*.stripe.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
const FILES = {
  '/': ['public/index.html', 'text/html; charset=utf-8'], '/app.js': ['public/app.js', 'text/javascript'], '/style.css': ['public/style.css', 'text/css'],
  '/embedded': ['public/embedded.html', 'text/html; charset=utf-8'], '/embedded.js': ['public/embedded.js', 'text/javascript'],
  '/connect-js/pure.js': ['node_modules/@stripe/connect-js/dist/pure.esm.js', 'text/javascript'],
};
// Made-up businesses. "canApply" stands for the owner or an admin: only they should see an offer.
const SAMPLE_CUSTOMERS = new Map([
  ['acct_sample_salon', {name: 'Marlow Street Salon', contact: 'Dana', email: 'dana@marlow-street-salon.example', kind: 'Hair salon'}],
  ['acct_sample_garage', {name: 'Northgate Auto Repair', contact: 'Sam', email: 'sam@northgate-auto.example', kind: 'Auto repair'}],
  ['acct_sample_bakery', {name: 'Fern & Rye Bakery', contact: 'Ari', email: 'ari@fern-and-rye.example', kind: 'Bakery', emailOptOutAt: 1790000000}],
]);
const PLATFORM = {name: 'Counterwise', address: '100 Example Avenue, Springfield, IL 62701'};
const escape = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const optOutPage = (text, ask) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Financing emails</title><link rel="stylesheet" href="/style.css"><main><h1>${escape(text)}</h1>${ask ? '<form method="post"><button>Stop these emails</button></form>' : ''}</main></html>`;
const read = req => new Promise((resolve, reject) => {
  const parts = []; let size = 0;
  req.on('data', c => { size += c.length; if (size > 1_000_000) { reject(new Error('Too large')); req.destroy(); } else parts.push(c); });
  req.on('end', () => resolve(Buffer.concat(parts))); req.on('error', reject);
});

export async function createApp({mode = 'sample', env = process.env, port = 4242, log = console.error, gatewayOptions} = {}) {
  if (!['sample','sandbox'].includes(mode)) throw new Error('Unsupported mode');
  const url = `http://localhost:${port}`, platform = {...PLATFORM, url};
  const store = createStore(), outbox = [], received = [];
  const optOutSecret = env.OPT_OUT_SECRET || randomBytes(32).toString('hex');
  let customers = structuredClone(SAMPLE_CUSTOMERS), gateway, sim, secret, clock, deliveries = Promise.resolve();

  if (mode === 'sample') {
    secret = `whsec_${randomBytes(24).toString('hex')}`; // made up for this run
    // The stand-in signs its events and posts them to the same handler that Stripe would.
    sim = createSim({emit: event => {
      const payload = JSON.stringify(event);
      const signature = Stripe.webhooks.generateTestHeaderString({payload, secret});
      deliveries = deliveries.then(() => receive(payload, signature));
    }});
    clock = sim.now;
    gateway = {
      retrieveOffer: async id => sim.retrieveOffer(id), markDelivered: async id => sim.markDelivered(id), listOffers: async a => sim.listOffers(a),
      summary: async a => sim.summary(a), link: async (_a, type) => `${url}/?screen=${type === 'capital_financing_offer' ? 'apply' : 'reporting'}`,
    };
  } else {
    const {createStripeGateway} = await import('./gateway-stripe.mjs');
    secret = env.STRIPE_WEBHOOK_SECRET;
    if (!secret?.startsWith('whsec_') || secret.includes('replace_me')) throw new Error('Set STRIPE_WEBHOOK_SECRET to the whsec_ secret that "stripe listen" prints');
    if (env.STRIPE_PUBLISHABLE_KEY && !/^pk_test_/.test(env.STRIPE_PUBLISHABLE_KEY)) throw new Error('Only sandbox publishable keys are allowed');
    if (!/^acct_/.test(env.CONNECTED_ACCOUNT_ID ?? '') || env.CONNECTED_ACCOUNT_ID.includes('replace_me')) throw new Error('Set CONNECTED_ACCOUNT_ID to a test connected account that has a financing offer');
    gateway = createStripeGateway({key: env.STRIPE_SECRET_KEY, platformUrl: url, options: gatewayOptions});
    customers = new Map([[env.CONNECTED_ACCOUNT_ID, {name: 'Sandbox business', email: 'owner@sandbox-business.example', kind: 'Your test account'}]]);
    clock = () => Math.floor(Date.now() / 1000);
  }

  const program = createProgram({
    gateway, store, customers, platform, now: clock, log,
    verify: (body, signature) => Stripe.webhooks.constructEvent(body, signature, secret),
    optOutUrl: account => `${url}/capital/unsubscribe?t=${encodeURIComponent(optOutToken(account, optOutSecret))}`,
    sendEmail: async mail => { outbox.unshift(mail); }, // nothing is emailed: connect your email service here after Stripe approves your copy
  });
  async function receive(body, signature) {
    const result = await program.handleWebhook(body, signature);
    if (result.status !== 400) {
      const e = JSON.parse(body);
      received.unshift({id: e.id, type: e.type, account: e.data?.object?.account, result: result.body});
      received.length = Math.min(received.length, 200);
    }
    return result;
  }
  // Sign-in is out of scope. This stands for "who is signed in", which must come from your session, never from the address bar.
  let session = {account: [...customers.keys()][0], canApply: true};

  async function state() {
    if (session.canApply) await program.showInProduct(session.account);
    const [offers, summary] = await Promise.all([gateway.listOffers(session.account), gateway.summary(session.account)]);
    return {
      mode, now: clock(), session, platform: platform.name,
      customers: [...customers].map(([id, c]) => ({id, name: c.name, kind: c.kind, emailOptOut: Boolean(c.emailOptOutAt)})),
      view: customerView({offers, summary, now: clock(), canApply: session.canApply}),
      events: received.filter(e => e.account === session.account).slice(0, 60),
      emails: outbox.filter(m => m.to === customers.get(session.account).email).slice(0, 3),
      transactions: (await store.transactionsFor(session.account)).slice(0, 8),
      sales: sim?.sales(session.account).slice(0, 5) ?? [],
    };
  }

  // Buttons in the sample demo. Each stands for something Stripe, the customer or time does.
  const sample = sim && {
    offer: () => sim.createOffer({account: session.account, amount: 1000000, fee: 100000, rate: 0.15}),
    refill: () => sim.createOffer({account: session.account, amount: 1500000, fee: 135000, rate: 0.15, product: 'refill'}),
    apply: v => sim.apply(v.offer?.id), approve: v => sim.approve(v.review?.id), reject: v => sim.reject(v.review?.id),
    expire: v => sim.expire(v.offer?.id), sale: () => sim.sale(session.account, 120000, {platformFee: 1200}),
    month: () => { for (let i = 0; i < 20; i++) { sim.advanceDays(1.5); sim.sale(session.account, 60000 + (i % 5) * 9000, {platformFee: 600}); } },
    refund: () => { const s = sim.sales(session.account).find(x => !x.refunded); if (!s) throw new Error('Record a sale first'); sim.refund(s.charge); },
    period: () => sim.closePeriod(session.account),
  };

  const server = createServer(async (req, res) => {
    const send = (status, body, type = 'application/json') => { res.writeHead(status, {'content-type': type, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store'}); res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    const go = location => { res.writeHead(303, {location, 'cache-control': 'no-store'}); res.end(); };
    try {
      const {pathname, searchParams} = new URL(req.url, url);
      const bound = server.address();
      const localPort = typeof bound === 'object' && bound ? bound.port : port;
      const hosts = new Set([`localhost:${localPort}`, `127.0.0.1:${localPort}`]);
      if (!hosts.has(req.headers.host)) return send(403, {error: 'Loopback host required'});
      if (req.headers.origin && !hosts.has(req.headers.origin.replace(/^http:\/\//, ''))) return send(403, {error: 'Loopback origin required'});
      if (req.method === 'POST' && pathname === '/webhook') {
        const result = await receive((await read(req)).toString('utf8'), req.headers['stripe-signature']);
        return send(result.status, result.body, 'text/plain');
      }
      // Opt-out: no sign-in, one button, and a time stamp to keep.
      if (pathname === '/capital/unsubscribe') {
        const customer = customers.get(readOptOutToken(searchParams.get('t'), optOutSecret));
        if (!customer) return send(400, optOutPage('This link is not valid. Reply to the email and we will stop them for you.'), 'text/html; charset=utf-8');
        if (req.method !== 'POST') return send(200, optOutPage(`Stop financing emails for ${customer.name}?`, true), 'text/html; charset=utf-8');
        customer.emailOptOutAt ??= clock();
        return send(200, optOutPage('Done. You will get no more emails about financing offers.'), 'text/html; charset=utf-8');
      }
      if (req.method === 'POST') {
        // Buttons only work from this page: another website cannot press them for you.
        if (req.headers['x-demo'] !== '1') return send(403, {error: 'Use the buttons on the page'});
        const body = JSON.parse((await read(req)).toString('utf8') || '{}');
        if (pathname === '/api/session') {
          if (!customers.has(body.account)) return send(400, {error: 'Unknown customer'});
          session = {account: body.account, canApply: body.canApply !== false};
          return send(200, await state());
        }
        if (pathname === '/api/account-session' && mode === 'sandbox') {
          if (!session.canApply) return send(403, {error: 'Owner role required'});
          return send(200, {clientSecret: await gateway.accountSession(session.account)});
        }
        const action = sample?.[pathname.replace('/api/sample/', '')];
        if (pathname.startsWith('/api/sample/') && action) {
          const {view} = await state();
          let note = '';
          try { action(view); } catch (e) { note = e.message; }
          await settle();
          return send(200, {...await state(), note});
        }
        return send(404, {error: 'Not found'});
      }
      if (pathname === '/api/state') return send(200, await state());
      if (pathname === '/api/config') return send(200, {mode, publishableKey: mode === 'sandbox' ? env.STRIPE_PUBLISHABLE_KEY ?? null : null});
      if (pathname === '/capital/accept_offer') return go(session.canApply ? await program.applicationLink(session.account) ?? '/?screen=no-offer' : '/?screen=ask-owner');
      if (pathname === '/capital/reporting') return go(session.canApply ? await program.reportingLink(session.account) ?? '/?screen=nothing-yet' : '/?screen=ask-owner');
      const file = FILES[pathname];
      if (file) return send(200, await readFile(new URL(file[0], import.meta.url)), file[1]);
      return send(404, 'Not found', 'text/plain');
    } catch (e) {
      log('Request failed');
      if (!res.headersSent) send(500, {error: 'Request failed. Check sandbox setup.'});
    }
  });
  async function settle() { let last; do { last = deliveries; await last; } while (last !== deliveries); }
  return {server, state, settle, outbox, received, sim, url};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const mode = process.argv.includes('--sandbox') ? 'sandbox' : 'sample';
  if (mode === 'sandbox') { try { process.loadEnvFile(); } catch { /* use the shell's settings */ } }
  try {
    const port = Number(process.env.PORT || 4242);
    const {server, url} = await createApp({mode, port});
    server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is in use. Try: PORT=4243 npm run demo` : e.message); process.exit(1); });
    server.listen(port, '127.0.0.1', () => console.log(`${mode === 'sample' ? 'Sample data, no Stripe account needed.' : 'Connected to your Stripe sandbox.'} Open ${url}`));
  } catch (e) { console.error(e.message); process.exit(1); }
}
