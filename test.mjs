import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {readFile} from 'node:fs/promises';
import Stripe from 'stripe';
import {offerCost, worthIt, yearlyCost, saleSplit, platformEstimate, DAYS_PER_MONTH} from './calc.mjs';
import {checkCopy} from './copycheck.mjs';
import {DISCLAIMERS, disclaimerFor} from './disclaimers.mjs';
import {customerView, formatMoney} from './offers.mjs';
import {offerNotice} from './email.mjs';
import {safePayout} from './payouts.mjs';
import {createSim} from './sim.mjs';
import {createStore} from './store.mjs';
import {createProgram} from './program.mjs';
import {optOutToken, readOptOutToken} from './optout.mjs';
import {createApp} from './server.mjs';
import {createStripeGateway} from './gateway-stripe.mjs';

const near = (a, b, tolerance) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not within ${tolerance} of ${b}`);

// ---------- cost ----------
test('Stripe’s own example offer: 20,000 + 2,000 at 15% needs 146,667 in sales', () => {
  const r = offerCost({advance: 20000, fee: 2000, rate: 0.15, monthlySales: 20000});
  assert.equal(r.total, 22000);
  near(r.salesNeeded, 146666.67, 0.01);
  near(r.months, 22000 / 3000, 0.05);
  assert.equal(r.withheldFirstMonth, 3000);
});
test('the yearly cost matches a separate bank-style calculation', () => {
  // Independent check: grow the balance daily at the found rate, subtract payments, and it must end at zero.
  const r = offerCost({advance: 20000, fee: 2000, rate: 0.15, monthlySales: 20000});
  const daily = r.yearlyCost / 365, pay = 3000 / DAYS_PER_MONTH;
  let balance = 20000, owed = 22000;
  while (owed > 0.005) { const p = Math.min(pay, owed); balance = balance * (1 + daily) - p; owed -= p; }
  near(balance, 0, 0.5);
});
test('faster sales make the same flat fee cost more per year, slower sales less', () => {
  const at = monthlySales => offerCost({advance: 20000, fee: 2000, rate: 0.15, monthlySales}).yearlyCost;
  assert.ok(at(40000) > at(20000) && at(20000) > at(10000));
});
test('no fee means no yearly cost; no sales means never paid', () => {
  assert.equal(offerCost({advance: 1000, fee: 0, rate: 0.1, monthlySales: 5000}).yearlyCost, 0);
  const none = offerCost({advance: 1000, fee: 100, rate: 0.1, monthlySales: 0});
  assert.deepEqual([none.finished, none.months, none.yearlyCost], [false, null, null]);
  assert.equal(yearlyCost(100, [{day: 1, amount: 100}]), 0);
});
test('a slow period triggers a bank debit for the shortfall, as in Stripe’s 2,000 minimum example', () => {
  const r = offerCost({advance: 10000, fee: 1000, rate: 0.1, monthlySales: 1500 / 0.1 / (60 / DAYS_PER_MONTH), minimum: 2000});
  assert.equal(r.bankDebits[0].day, 60);
  near(r.bankDebits[0].amount, 500, 0.01);
});
test('a payment rate above what the business keeps eats into the money it received', () => {
  const thin = worthIt({advance: 20000, fee: 2000, rate: 0.15, keepPct: 10});
  assert.equal(thin.extraSales, 20000);
  assert.equal(thin.extraSalesAll, 220000);
  near(thin.perHundred, -5, 1e-9);
  near(thin.drain, 7333.33, 0.01);
  assert.equal(worthIt({advance: 20000, fee: 2000, rate: 0.15, keepPct: 20}).drain, 0);
  assert.equal(worthIt({advance: 20000, fee: 2000, rate: 0.15, keepPct: 0}).extraSales, null);
});
test('the day-by-day balance starts at the total and ends at zero', () => {
  const r = offerCost({advance: 20000, fee: 2000, rate: 0.15, monthlySales: 20000});
  assert.deepEqual([r.leftByDay[0], r.leftByDay.length, r.leftByDay.at(-1)], [22000, r.days + 1, 0]);
});
test('one sale: Stripe’s example of five 100 sales, 15% and a 4 app fee leaves 405', () => {
  const s = saleSplit({amount: 100, rate: 0.15, platformFee: 4});
  assert.deepEqual([s.withheld * 5, s.platformFee * 5, s.keeps * 5], [75, 20, 405]);
});
test('platform estimate is plain multiplication, and bad input is refused', () => {
  assert.deepEqual(platformEstimate({eligibleAccounts: 200, acceptPct: 10, averageAdvance: 5000, sharePct: 1}), {accepted: 20, financed: 100000, earnings: 1000});
  for (const bad of [{advance: 0}, {rate: 0}, {rate: 1.2}, {monthlySales: -1}, {fee: NaN}]) {
    assert.throws(() => offerCost({advance: 1, fee: 0, rate: 0.1, monthlySales: 1, ...bad}), RangeError);
  }
});

// ---------- wording ----------
test('the copy checker flags every phrase we took from Stripe’s prohibited list', () => {
  for (const phrase of ['low interest rates', 'high-rate APR', 'You are preapproved', 'pre-approved today', 'Repay from sales', 'repayment is easy', 'pay it back whenever', 'Get a loan', 'when approved', 'instant financing', 'funds the next business day', 'In 2 business days', 'money right away', 'No credit check', 'offer from Acme', 'Scan to view offer', 'Consumer financing', 'Use the paycheck to cover your financing', 'the amount you are eligible to borrow', 'Better rates than your bank', 'You qualify!', 'You will get the money tomorrow', 'won’t affect your credit', 'No paperwork', 'No applications', 'financing from Acme', 'offer from Stripe', 'Powered by Stripe Capital', 'for any of your needs', 'household purposes', 'low-risk option', 'no downsides', 'responsible lending', 'automatically eligible', 'short-term business expenses', 'only pay when you get paid']) {
    assert.ok(checkCopy(phrase).findings.some(f => f.level === 'block'), `missed: ${phrase}`);
  }
});
test('Stripe’s approved phrases pass', () => {
  const ok = ['You’re prequalified', 'A flat fee', 'Pay through a portion of your daily sales', 'Typically in 2 business days', 'As soon as 2 business days', 'If approved', 'Financing through Acme', 'Powered through Stripe Capital', 'immediate business expenses', 'Applying might require a personal credit check, but this won’t affect your personal credit score.'];
  for (const phrase of ok) assert.deepEqual(checkCopy(phrase).findings, [], phrase);
});
test('required disclaimers contain “loans” but do not trip the checker, and a missing one is reported', () => {
  for (const [variant, country] of [['celtic_us_loan', 'US'], ['youlend_uk_mca', 'UK'], ['fundbox_au_financing', 'AU'], ['fundbox_ca_financing', 'CA']]) {
    const r = checkCopy(`Business financing through Acme. ${DISCLAIMERS[variant].join(' ')}`, {country});
    assert.ok(r.ok, `${country}: ${JSON.stringify(r)}`);
  }
  assert.match(checkCopy('Business financing').missing[0], /disclaimer/);
  assert.equal(checkCopy('').ok, false);
  assert.throws(() => checkCopy('x', {country: 'BR'}), RangeError);
});

// ---------- what the customer sees ----------
const offer = (extra = {}) => ({id: 'o1', account: 'a1', created: 100, expires_after: 1000, status: 'delivered', product_type: 'standard', disclaimer_variant: 'celtic_us_loan', offered_terms: {advance_amount: 500000, fee_amount: 50000, withhold_rate: 0.1, currency: 'usd'}, ...extra});
test('an offer shows only when delivered, in date, with legal text, to someone who can apply', () => {
  const screen = (o, extra) => customerView({offers: [o], now: 500, ...extra}).screen;
  assert.equal(screen(offer()), 'offer');
  assert.equal(screen(offer({status: 'undelivered'})), 'none');
  assert.equal(screen(offer(), {now: 1000}), 'none');
  assert.equal(screen(offer({disclaimer_variant: 'something_new'})), 'none');
  assert.equal(screen(offer(), {canApply: false}), 'none');
  assert.equal(disclaimerFor({}), null);
});
test('a refill offer sits next to active financing, and two active financings can exist at once', () => {
  const v = customerView({offers: [offer({id: 'old', status: 'paid_out'}), offer({id: 'new', product_type: 'refill', created: 200})], now: 500});
  assert.deepEqual([v.screen, v.offer.id, v.offer.refill, v.active.length], ['active_with_offer', 'new', true, 1]);
  assert.equal(customerView({offers: [offer({id: 'x', status: 'paid_out'}), offer({id: 'y', status: 'paid_out'})], now: 500}).active.length, 2);
});
test('a declined application says so, until something newer happens, and carries the legal text', () => {
  const declined = offer({status: 'rejected'});
  const v = customerView({offers: [declined], now: 500});
  assert.deepEqual([v.screen, v.support], ['not_approved', 'capital-support@stripe.com']);
  assert.match(v.legal, /Celtic Bank/);
  // Stripe can decline and send a counteroffer: the new offer wins.
  assert.equal(customerView({offers: [declined, offer({id: 'o2', created: 300})], now: 500}).screen, 'offer');
});
test('every screen that mentions the financing carries its legal text', () => {
  for (const status of ['delivered', 'accepted', 'paid_out', 'rejected', 'fully_repaid']) assert.ok(customerView({offers: [offer({status})], now: 500}).legal, status);
  assert.equal(customerView({offers: [], now: 500}).legal, null);
});
test('with two active financings, the one-financing summary is not shown as the total', () => {
  const summary = {details: {paid_amount: 1, remaining_amount: 9, withhold_rate: 0.1, currency: 'gbp', current_repayment_interval: null}};
  assert.ok(customerView({offers: [offer({status: 'paid_out'})], summary, now: 500}).progress);
  assert.equal(customerView({offers: [offer({status: 'paid_out'}), offer({id: 'b', status: 'paid_out'})], summary, now: 500}).progress, null);
});
test('no second offer is shown while an application is in review', () => {
  assert.equal(customerView({offers: [offer({status: 'accepted'}), offer({id: 'o2', created: 300})], now: 500}).screen, 'in_review');
});
test('money formatting follows the currency', () => {
  assert.equal(formatMoney(123456, 'usd'), '$1,234.56');
  assert.equal(formatMoney(500000, 'gbp'), '£5,000');
  assert.equal(formatMoney(5000, 'jpy'), '¥5,000');
});

// ---------- the offer notice ----------
const PLATFORM = {name: 'Counterwise', url: 'https://counterwise.example', address: '100 Example Avenue, Springfield, IL 62701'};
test('the offer email passes our own copy check, copies Stripe and never contains a Stripe link', () => {
  const mail = offerNotice({offer: offer({expires_after: 1800000000}), customer: {name: 'Marlow Street Salon', email: 'dana@example.com'}, platform: PLATFORM, optOutUrl: 'https://counterwise.example/capital/unsubscribe?t=x'});
  const r = checkCopy(`${mail.subject}\n${mail.text}`, {kind: 'email'});
  assert.ok(r.ok, JSON.stringify(r));
  assert.equal(mail.bcc, 'capital-offers@stripe.com');
  assert.doesNotMatch(mail.text, /connect\.stripe\.com/);
  assert.match(mail.text, /Total to pay: \$5,500/);
});
test('no email without approved legal text', () => {
  assert.throws(() => offerNotice({offer: offer({disclaimer_variant: 'new_partner'}), customer: {name: 'X', email: 'x@example.com'}, platform: PLATFORM, optOutUrl: 'https://x.example'}), /No approved disclaimer/);
});

test('minimums and bank debits are mentioned only for financing that has them', () => {
  const text = extra => offerNotice({offer: offer({expires_after: 1800000000, ...extra}), customer: {name: 'X', email: 'x@example.com'}, platform: PLATFORM, optOutUrl: 'https://x.example'}).text.split('Questions about')[0];
  assert.match(text({financing_type: 'flex_loan'}), /60 days.*bank account/);
  assert.match(text({financing_type: 'loan', disclaimer_variant: 'fundbox_ca_financing'}), /30 days.*bank account/);
  for (const variant of ['youlend_us_mca', 'youlend_uk_mca', 'youlend_fr_financing', 'youlend_de_financing']) assert.doesNotMatch(text({financing_type: 'cash_advance', disclaimer_variant: variant}), /minimum|debit/i);
});
test('an email that does not say it is an advertisement is flagged', () => {
  assert.ok(checkCopy('Business financing', {kind: 'email'}).missing.some(m => /advertisement/.test(m)));
});
test('no email without an opt-out link, and support and complaints addresses are in it', () => {
  const args = {offer: offer({expires_after: 1800000000}), customer: {name: 'X', email: 'x@example.com'}, platform: PLATFORM};
  assert.throws(() => offerNotice(args), /opt-out/);
  assert.match(offerNotice({...args, optOutUrl: 'https://x.example'}).text, /Complaints: capital-support@stripe\.com/);
  assert.match(offerNotice({...args, offer: offer({expires_after: 1800000000, disclaimer_variant: 'youlend_fr_financing'}), optOutUrl: 'https://x.example'}).text, /stripe-assistance@youlend\.com[^]*Toutes les demandes/);
});

// ---------- payouts ----------
test('withholding is subtracted from a payout, and financing money is never paid out twice', () => {
  const transactions = [{type: 'charge', net: 50000, currency: 'usd'}, {type: 'application_fee', net: -2000, currency: 'usd'}, {type: 'financing_paydown', net: -7500, currency: 'usd'}, {type: 'financing_payout', net: 1000000, currency: 'usd'}];
  assert.deepEqual(safePayout({transactions, available: 40500}), {payments: 48000, withheld: -7500, expected: 40500, payout: 40500});
  assert.equal(safePayout({transactions, available: 30000}).payout, 30000);
  assert.equal(safePayout({transactions: [{type: 'charge', net: -100, currency: 'usd'}], available: 0}).payout, 0);
  assert.equal(safePayout({transactions: [...transactions, {type: 'financing_paydown_reversal', net: 1500, currency: 'usd'}], available: 99999}).payout, 42000);
  // A refill pays off the old balance out of the new money, not out of sales.
  assert.equal(safePayout({transactions: [...transactions, {type: 'financing_paydown', net: -200000, currency: 'usd', source: {details: {reason: 'refill'}}}], available: 40500}).payout, 40500);
  assert.throws(() => safePayout({transactions: [{type: 'charge', net: 1, currency: 'usd'}, {type: 'charge', net: 1, currency: 'eur'}], available: 2}), /one currency/);
});

// ---------- events ----------
const SECRET = 'whsec_test_secret';
function setup({optOut = false, failSend = 0, failMark = 0} = {}) {
  const events = [], sent = [], store = createStore();
  const sim = createSim({emit: e => events.push(e)});
  const gateway = {
    retrieveOffer: async id => sim.retrieveOffer(id), listOffers: async a => sim.listOffers(a), link: async (a, type) => `https://stripe.example/${type}/${a}`,
    markDelivered: async id => { if (failMark-- > 0) throw new Error('network'); return sim.markDelivered(id); },
  };
  const program = createProgram({
    gateway, store, platform: PLATFORM, now: sim.now, log: () => {},
    customers: new Map([['a1', {name: 'Marlow Street Salon', email: 'dana@example.com', emailOptOutAt: optOut ? 1 : null}]]),
    optOutUrl: a => `https://counterwise.example/capital/unsubscribe?t=${a}`,
    sendEmail: async m => { if (failSend-- > 0) throw new Error('mail server down'); sent.push(m); },
    verify: (b, s) => Stripe.webhooks.constructEvent(b, s, SECRET),
  });
  const post = (event, secret = SECRET) => { const payload = JSON.stringify(event); return program.handleWebhook(payload, Stripe.webhooks.generateTestHeaderString({payload, secret})); };
  const make = extra => sim.createOffer({account: 'a1', amount: 500000, fee: 50000, rate: 0.1, ...extra});
  return {events, sent, store, sim, program, post, make};
}
test('a new offer sends one notice, then is marked delivered', async () => {
  const t = setup(), o = t.make();
  assert.equal((await t.post(t.events[0])).status, 200);
  assert.equal(t.sent.length, 1);
  assert.equal(t.sim.retrieveOffer(o.id).status, 'delivered');
});
test('a forged event is refused and changes nothing', async () => {
  const t = setup(); t.make();
  assert.equal((await t.post(t.events[0], 'whsec_wrong')).status, 400);
  assert.equal(t.sent.length, 0);
});
test('the same event ten times at once still sends one email', async () => {
  const t = setup(); t.make();
  await Promise.all(Array.from({length: 10}, () => t.post(t.events[0])));
  await t.post({...t.events[0], id: 'evt_another_copy'});
  assert.equal(t.sent.length, 1);
});
test('if the email fails, the offer is not marked delivered and Stripe is asked to retry', async () => {
  const t = setup({failSend: 1}), o = t.make();
  assert.equal((await t.post(t.events[0])).status, 503);
  assert.equal(t.sim.retrieveOffer(o.id).status, 'undelivered');
  assert.equal((await t.post(t.events[0])).status, 200);
  assert.deepEqual([t.sent.length, t.sim.retrieveOffer(o.id).status], [1, 'delivered']);
});
test('if only the “delivered” call fails, the retry does not send a second email', async () => {
  const t = setup({failMark: 1}), o = t.make();
  assert.equal((await t.post(t.events[0])).status, 503);
  await t.post(t.events[0]);
  assert.deepEqual([t.sent.length, t.sim.retrieveOffer(o.id).status], [1, 'delivered']);
});
test('events that arrive out of order cannot bring an old status back, or send a late email', async () => {
  const t = setup(), o = t.make();
  t.sim.markDelivered(o.id); t.sim.apply(o.id); t.sim.approve(o.id);
  for (const e of [...t.events].reverse()) await t.post(e);
  assert.equal((await t.store.offersFor('a1'))[0].status, 'paid_out');
  assert.equal(t.sent.length, 0);
});
test('a customer who opted out gets no email; showing the offer in the product counts as delivery', async () => {
  const t = setup({optOut: true}), o = t.make();
  await t.post(t.events[0]);
  assert.deepEqual([t.sent.length, t.sim.retrieveOffer(o.id).status], [0, 'undelivered']);
  await t.program.showInProduct('a1');
  assert.equal(t.sim.retrieveOffer(o.id).status, 'delivered');
});
test('a replacement arrives already delivered: it is shown, it replaces the old offer, and no email is sent', async () => {
  const t = setup(), old = t.make();
  await t.post(t.events[0]);
  const next = t.sim.createOffer({account: 'a1', amount: 900000, fee: 80000, rate: 0.1, replacementFor: old.id});
  await t.post(t.events.at(-1));
  assert.equal(t.sent.length, 1);
  assert.deepEqual([t.sim.retrieveOffer(old.id).status, t.sim.retrieveOffer(next.id).status], ['replaced', 'delivered']);
  assert.equal(customerView({offers: await t.store.offersFor('a1'), now: t.sim.now()}).offer.id, next.id);
});
test('the sent email is kept with the offer', async () => {
  const t = setup(), o = t.make();
  await t.post(t.events[0]);
  assert.match((await t.store.notice(o.id)).mail.text, /Total to pay/);
});
test('an opt-out link cannot be made for another customer', () => {
  const token = optOutToken('acct_1', 'secret');
  assert.equal(readOptOutToken(token, 'secret'), 'acct_1');
  for (const bad of [token.replace('acct_1', 'acct_2'), optOutToken('acct_1', 'other'), 'acct_1', '', undefined]) assert.equal(readOptOutToken(bad, 'secret'), null);
});
test('a tracking link is made only when there is something to track', async () => {
  const t = setup(), o = t.make();
  t.sim.markDelivered(o.id);
  assert.equal(await t.program.reportingLink('a1'), null);
  t.sim.apply(o.id);
  assert.match(await t.program.reportingLink('a1'), /capital_financing_reporting/);
});
test('live-mode, unknown-type and unknown-customer events are ignored without errors', async () => {
  const t = setup(); t.make();
  assert.match((await t.post({...t.events[0], livemode: true})).body, /live mode/);
  assert.match((await t.post({...t.events[0], id: 'e2', type: 'charge.succeeded'})).body, /not used/);
  t.make({account: 'someone_else'});
  assert.equal((await t.post(t.events[1])).status, 200);
  assert.equal(t.sent.length, 0);
});
test('an application link is made only when that customer has an open offer', async () => {
  const t = setup(), o = t.make();
  assert.equal(await t.program.applicationLink('a1'), null);
  t.sim.markDelivered(o.id);
  assert.match(await t.program.applicationLink('a1'), /capital_financing_offer\/a1$/);
  assert.equal(await t.program.applicationLink('a2'), null);
  t.sim.advanceDays(31);
  assert.equal(await t.program.applicationLink('a1'), null);
});

// ---------- the stand-in for Stripe ----------
function funded(extra) {
  const sim = createSim(), o = sim.createOffer({account: 'a', amount: 1000000, fee: 100000, rate: 0.15, ...extra});
  sim.markDelivered(o.id); sim.apply(o.id); sim.approve(o.id);
  return {sim, o};
}
test('withholding never takes more than what is left, and every cent adds up', () => {
  const {sim, o} = funded();
  for (let i = 0; i < 200 && sim.retrieveOffer(o.id).status === 'paid_out'; i++) sim.sale('a', 73337);
  const paid = sim.listTransactions('a').filter(t => t.type === 'payment').reduce((s, t) => s + t.details.total_amount, 0);
  assert.deepEqual([paid, sim.retrieveOffer(o.id).status, sim.summary('a').details.remaining_amount], [1100000, 'fully_repaid', 0]);
  assert.equal(sim.sale('a', 50000).withheld, 0);
});
test('refunding a sale does not return the withheld part', () => {
  const {sim} = funded(), sale = sim.sale('a', 100000), before = sim.summary('a').details.paid_amount;
  sim.refund(sale.charge);
  assert.equal(sim.summary('a').details.paid_amount, before);
  assert.equal(before, 15000);
});
test('a slow 60-day period ends in a debit for the shortfall; an advance with no minimum has none', () => {
  const {sim} = funded();
  sim.sale('a', 100000);
  assert.equal(sim.closePeriod('a').shortfall, Math.ceil(1100000 / 9) - 15000);
  assert.equal(funded({type: 'cash_advance', variant: 'youlend_us_mca'}).sim.closePeriod('a').shortfall, 0);
});
test('a refill pays off the old balance first and the customer gets the difference', () => {
  const {sim, o} = funded();
  sim.sale('a', 6000000);
  const left = sim.summary('a').details.remaining_amount;
  const r = sim.createOffer({account: 'a', amount: 1500000, fee: 135000, rate: 0.15, product: 'refill'});
  sim.markDelivered(r.id); sim.apply(r.id);
  assert.deepEqual([sim.approve(r.id).received, sim.retrieveOffer(o.id).status], [1500000 - left, 'fully_repaid']);
});
test('steps cannot be skipped', () => {
  const sim = createSim(), o = sim.createOffer({account: 'a', amount: 100, fee: 10, rate: 0.1});
  assert.throws(() => sim.apply(o.id), /undelivered/);
  assert.throws(() => sim.approve(o.id), /undelivered/);
  sim.markDelivered(o.id);
  assert.throws(() => sim.apply(o.id, 101), /up to the offer/);
});

// ---------- the running demo ----------
async function running(options, run) {
  const app = await createApp({log: () => {}, ...options});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = async (path, body = {}, headers = {'x-demo': '1'}) => { const r = await fetch(base + path, {method: 'POST', headers, body: JSON.stringify(body), redirect: 'manual'}); return {status: r.status, body: await r.json().catch(() => null)}; };
  try { await run({app, base, post}); } finally { app.server.close(); app.server.closeAllConnections(); }
}
test('the demo runs from first offer to fully paid with no keys', () => running({}, async ({base, post}) => {
  assert.equal((await fetch(base)).status, 200);
  assert.equal((await post('/api/sample/offer')).body.view.screen, 'offer');
  assert.equal((await fetch(`${base}/capital/accept_offer`, {redirect: 'manual'})).headers.get('location'), 'http://localhost:4242/?screen=apply');
  assert.equal((await post('/api/sample/apply')).body.view.screen, 'in_review');
  let s = (await post('/api/sample/approve')).body;
  assert.equal(s.view.screen, 'active');
  assert.equal(s.emails.length, 1);
  for (let i = 0; i < 12 && s.view.screen === 'active'; i++) s = (await post('/api/sample/month')).body;
  assert.equal(s.view.screen, 'paid');
  assert.ok(s.events.every(e => ['ok', 'Ignored: already handled'].includes(e.result)));
}));
test('staff who cannot apply see no offer; other websites cannot press the buttons', () => running({}, async ({base, post}) => {
  await post('/api/sample/offer');
  assert.equal((await post('/api/session', {account: 'acct_sample_salon', canApply: false})).body.view.screen, 'none');
  assert.match((await fetch(`${base}/capital/accept_offer`, {redirect: 'manual'})).headers.get('location'), /ask-owner/);
  assert.equal((await post('/api/sample/expire', {}, {})).status, 403);
  assert.equal((await post('/api/session', {account: 'acct_unknown'})).status, 400);
  assert.equal((await post('/webhook', {type: 'x'})).status, 400);
}));

test('opting out works without signing in, needs one press, and stops the emails', () => running({}, async ({app, base, post}) => {
  await post('/api/sample/offer');
  const link = app.outbox[0].text.match(/unsubscribe\?t=\S+/)[0], page = `${base}/capital/${link}`;
  assert.match(await (await fetch(page)).text(), /Stop financing emails for Marlow Street Salon/);
  assert.equal((await post('/api/session', {account: 'acct_sample_salon'})).body.customers[0].emailOptOut, false);
  assert.match(await (await fetch(page, {method: 'POST'})).text(), /Done/);
  assert.equal((await post('/api/session', {account: 'acct_sample_salon'})).body.customers[0].emailOptOut, true);
  assert.equal((await fetch(`${base}/capital/unsubscribe?t=acct_sample_garage.x`)).status, 400);
}));

// ---------- the Stripe side, against a local server that records each request ----------
test('sandbox mode sends Stripe the requests its docs describe', async () => {
  const calls = [];
  const api = createServer((req, res) => {
    let body = ''; req.on('data', d => body += d);
    req.on('end', () => {
      calls.push({call: `${req.method} ${req.url}`, body: decodeURIComponent(body), account: req.headers['stripe-account'], version: req.headers['stripe-version']});
      const reply = req.url.startsWith('/v1/capital/financing_offers?') ? {object: 'list', has_more: false, url: '/v1/capital/financing_offers', data: [offer({id: 'financingoffer_1'})]}
        : req.url === '/v1/account_links' ? {object: 'account_link', url: 'https://connect.stripe.com/capital/offer/abc'}
        : req.url === '/v1/account_sessions' ? {object: 'account_session', client_secret: 'accs_secret_test'} : offer({id: 'financingoffer_1'});
      res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(reply));
    });
  });
  await new Promise(r => api.listen(0, '127.0.0.1', r));
  try {
    const g = createStripeGateway({key: 'sk_test_123', platformUrl: 'http://localhost:4242', options: {host: '127.0.0.1', port: api.address().port, protocol: 'http', maxNetworkRetries: 0}});
    await g.retrieveOffer('financingoffer_1');
    await g.markDelivered('financingoffer_1');
    assert.equal((await g.listOffers('acct_1')).length, 1);
    await g.summary('acct_1');
    assert.match(await g.link('acct_1', 'capital_financing_offer'), /connect\.stripe\.com/);
    assert.equal(await g.accountSession('acct_1'), 'accs_secret_test');
  } finally { api.close(); api.closeAllConnections(); }
  assert.deepEqual(calls.map(c => c.call), [
    'GET /v1/capital/financing_offers/financingoffer_1',
    'POST /v1/capital/financing_offers/financingoffer_1/mark_delivered',
    'GET /v1/capital/financing_offers?connected_account=acct_1&limit=100',
    'GET /v1/capital/financing_summary',
    'POST /v1/account_links',
    'POST /v1/account_sessions',
  ]);
  assert.equal(calls[3].account, 'acct_1');
  assert.match(calls[4].body, /type=capital_financing_offer/);
  assert.match(calls[4].body, /refresh_url=http:\/\/localhost:4242\/capital\/accept_offer/);
  assert.match(calls[5].body, /components\[capital_financing_promotion\]\[enabled\]=true/);
  assert.ok(calls.every(c => /preview$/.test(c.version)), calls[0].version);
});
test('live keys and placeholder keys are refused', async () => {
  for (const key of ['sk_live_123', 'rk_live_123', '', 'sk_test_replace_me', undefined]) assert.throws(() => createStripeGateway({key, platformUrl: ''}), /sandbox key/);
  await assert.rejects(createApp({mode: 'sandbox', env: {STRIPE_WEBHOOK_SECRET: 'whsec_replace_me'}}), /WEBHOOK_SECRET/);
});
test('no secrets and no em dashes in the files people read', async () => {
  for (const f of ['README.md', '.env.example', 'server.mjs', 'public/index.html', 'public/app.js', 'email.mjs']) {
    const text = await readFile(new URL(f, import.meta.url), 'utf8');
    assert.doesNotMatch(text, /[sr]k_live_[0-9A-Za-z]{8}|sk_test_(?!replace_me|\.\.\.)[0-9A-Za-z]{8}/, f);
    assert.doesNotMatch(text, /\u2014/, f);
  }
});


test('rejects foreign host and origin while loopback remains usable', () => running({}, async ({base, post}) => {
  const status=await new Promise((resolve,reject)=>{const q=request(base,{headers:{host:'example.invalid'}},r=>{r.resume();resolve(r.statusCode);});q.on('error',reject);q.end();});
  assert.equal(status,403);
  assert.equal((await post('/api/sample/offer',{}, {'x-demo':'1',origin:'https://example.invalid'})).status,403);
  assert.equal((await fetch(base)).status,200);
}));
test('nominal annualization handles daily IRR above 100 percent', () => {
  assert.ok(Math.abs(yearlyCost(100,[{day:1,amount:300}])-730)<1e-6);
});
