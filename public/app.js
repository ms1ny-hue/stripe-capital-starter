const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children.filter(c => c != null)); return e; };
const money = (minor, currency = 'usd') => (minor / 100).toLocaleString('en-US', {style: 'currency', currency, minimumFractionDigits: minor % 100 ? 2 : 0});
const date = s => new Date(s * 1000).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const MESSAGES = {
  apply: 'In a sandbox this link opens Stripe’s application page. Here, press “Customer applies”.',
  reporting: 'In a sandbox this link opens Stripe’s page with the balance, payments and contract.',
  'no-offer': 'There is no open offer for this customer.', 'ask-owner': 'Only the owner or an admin can see or accept an offer.',
  'nothing-yet': 'There is no financing to track yet.',
};
let state;

async function call(path, body) {
  const res = await fetch(path, body === undefined ? {} : {method: 'POST', headers: {'content-type': 'application/json', 'x-demo': '1'}, body: JSON.stringify(body)});
  const json = await res.json();
  if (!res.ok) { say(json.error); return; }
  state = json;
  draw();
  say(json.note);
}
function say(text) { $('notice').textContent = text ?? ''; $('notice').hidden = !text; }

function card(v) {
  const parts = [];
  if (v.offer) {
    const o = v.offer;
    parts.push(el('p', {className: 'eyebrow', textContent: o.refill ? 'More financing available' : 'Business financing'}),
      el('h2', {textContent: `You’re prequalified for up to ${money(o.amount, o.currency)}`}),
      el('dl', {}, ...row('Flat fee', money(o.fee, o.currency)), ...row('Total to pay', money(o.total, o.currency)), ...row('Payment rate', `${+(o.rate * 100).toFixed(2)}% of your card sales`), ...row('Open until', date(o.expiresAt))),
      el('p', {textContent: `You pay your financing through a portion of your daily sales. ${o.minimum ?? ''}`}),
      el('a', {className: 'button', href: '/capital/accept_offer', textContent: 'See your offer'}));
  }
  if (v.review) parts.push(el('h2', {textContent: 'Your application is in review'}), el('p', {textContent: `You asked for ${money(v.review.amount, v.review.currency)}. Stripe emails you if it needs anything else.`}), el('a', {className: 'button quiet', href: '/capital/reporting', textContent: 'Track your application'}));
  if (v.screen === 'not_approved') parts.push(el('h2', {textContent: 'Your application was not approved'}), el('p', {textContent: `Stripe makes this decision. For questions about it, write to ${v.support}. A new offer can appear here later if you become eligible again.`}));
  if (v.progress) {
    const p = v.progress;
    parts.push(el('h2', {textContent: `${money(p.remaining, p.currency)} left to pay`}),
      Object.assign(el('progress', {max: 100, value: Math.round(p.share * 100)}), {ariaLabel: 'Share paid'}),
      el('p', {textContent: `${money(p.paid, p.currency)} of ${money(p.total, p.currency)} paid. ${+(p.rate * 100).toFixed(2)}% of each sale goes toward it.`}),
      p.period ? el('p', {textContent: p.period.remaining > 0 ? `Minimum for this period: ${money(p.period.remaining, p.currency)} still to go by ${date(p.period.dueAt)}. If sales don’t cover it, the rest is debited from the bank account.` : `Minimum for this period: met.`}) : null,
      el('a', {className: 'button quiet', href: '/capital/reporting', textContent: 'See payments and contract'}));
  }
  if (!parts.length) parts.push(el('h2', {textContent: v.past.length ? 'Your financing is fully paid' : 'No financing to show'}), el('p', {textContent: v.hiddenReason === 'viewer_cannot_apply' ? 'There is an offer, but this person is not the owner or an admin, so nothing is shown.' : v.past.length ? 'Past financing stays on file for your records.' : 'Not every business is eligible. Eligibility depends on payment history and is checked by Stripe every day.'}));
  if (v.legal) parts.push(el('p', {className: 'small', textContent: v.legal}));
  return parts;
}
const row = (k, v) => [el('dt', {textContent: k}), el('dd', {textContent: v})];

function steps(v) {
  const list = [];
  if (v.offer) list.push(['apply', 'Customer applies'], ['expire', '30 days pass, offer expires']);
  if (v.review) list.push(['approve', 'Stripe approves and pays out'], ['reject', 'Stripe declines']);
  if (v.active.length) {
    list.push(['sale', 'Customer makes a $1,200 sale'], ['month', 'A month of sales'], ['refund', 'Refund the latest sale']);
    if (v.progress?.period) list.push(['period', '60-day period ends']);
    if (v.progress?.share >= 0.8 && !v.offer && !v.review) list.push(['refill', 'Stripe offers a refill']);
  }
  if (!v.offer && !v.review && !v.active.length) list.push(['offer', 'Stripe creates an offer']);
  return list;
}

function draw() {
  const v = state.view;
  $('mode').textContent = state.mode === 'sample' ? 'Sample data. Not an offer of financing.' : 'Your Stripe sandbox';
  $('account').replaceChildren(...state.customers.map(c => el('option', {value: c.id, textContent: `${c.name} (${c.kind})${c.emailOptOut ? ', no emails' : ''}`, selected: c.id === state.session.account})));
  $('owner').checked = state.session.canApply;
  $('card').replaceChildren(...card(v));
  $('steps-box').hidden = state.mode !== 'sample';
  $('steps').replaceChildren(...steps(v).map(([id, label]) => el('button', {textContent: label, onclick: () => call(`/api/sample/${id}`, {})})));
  $('sales').replaceChildren(...(state.sales.length ? [el('h2', {textContent: 'Latest sales'}), el('div', {className: 'scroll'}, el('table', {}, el('thead', {}, el('tr', {}, ...['Sale', 'Your platform fee', 'Toward financing', 'Before card fees, they keep'].map(h => el('th', {className: 'n', textContent: h})))), el('tbody', {}, ...state.sales.map(s => el('tr', {}, ...[money(s.amount) + (s.refunded ? ' (refunded)' : ''), money(s.platformFee), money(s.withheld), s.refunded ? 'Withheld part stays with the financing' : money(s.amount - s.platformFee - s.withheld)].map(t => el('td', {className: 'n', textContent: t})))))))] : []));
  $('events').replaceChildren(...(state.events.length ? grouped(state.events).map(e => el('li', {}, el('code', {textContent: e.type}), el('span', {textContent: e.count > 1 ? `${e.result}, ${e.count} times` : e.result}))) : [el('li', {textContent: 'Nothing yet'})]));
  $('emails').replaceChildren(...(state.emails.length ? state.emails.map(m => el('details', {}, el('summary', {textContent: m.subject}), el('pre', {textContent: `To: ${m.to}\nBcc: ${m.bcc}\n\n${m.text}`}))) : [el('p', {textContent: 'None'})]));
  $('transactions').replaceChildren(...state.transactions.map(t => el('tr', {}, el('td', {textContent: t.type}), el('td', {textContent: (t.details.reason ?? '').replaceAll('_', ' ')}), el('td', {className: 'n', textContent: money(t.details.total_amount, t.details.currency)}))));
}
function grouped(events) {
  const out = [];
  for (const e of events) { const last = out.at(-1); if (last && last.type === e.type && last.result === e.result) last.count++; else out.push({...e, count: 1}); }
  return out;
}
const session = () => call('/api/session', {account: $('account').value, canApply: $('owner').checked});
$('account').onchange = session;
$('owner').onchange = session;
await call('/api/state');
const screen = new URLSearchParams(location.search).get('screen');
if (MESSAGES[screen]) say(MESSAGES[screen]);
