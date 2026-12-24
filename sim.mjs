// A small stand-in for Stripe Capital, so the demo runs with no account and no keys.
// Object shapes and event names follow Stripe's docs. The behavior is simplified, and the businesses and amounts are made up.
// It has no Node imports, so the same file also runs in the browser demo.

const DAY = 86400;
const clone = o => JSON.parse(JSON.stringify(o));

export function createSim({start = 1798070400, emit = () => {}} = {}) {
  let now = start, n = 0;
  const offers = new Map(), summaries = new Map(), transactions = [], sales = [], idle = {object: 'capital.financing_summary', details: null, financing_offer: null, status: 'none'};
  const id = prefix => `${prefix}_sample_${String(++n).padStart(4, '0')}`;

  function event(type, object) {
    const e = {id: id('evt'), object: 'event', type, created: now, livemode: false, data: {object: clone(object)}};
    emit(e);
    return e;
  }
  function setStatus(offer, status) {
    offer.status = status;
    event(`capital.financing_offer.${status}`, offer);
  }
  function mustBe(offer, ...statuses) {
    if (!offer) throw new Error('No such financing offer');
    if (!statuses.includes(offer.status)) throw new Error(`Offer is ${offer.status}, expected ${statuses.join(' or ')}`);
  }
  function record(account, offer, type, reason, amount, extra = {}) {
    const terms = offer.accepted_terms;
    const total = terms.advance_amount + terms.fee_amount;
    const advance = type === 'payout' ? amount : Math.round(amount * terms.advance_amount / total);
    const t = {
      id: id('cptxn'), object: 'capital.financing_transaction', account, created_at: now, livemode: false, type, financing_offer: offer.id,
      details: {advance_amount: advance, fee_amount: amount - advance, total_amount: amount, currency: terms.currency, reason, ...extra},
      user_facing_description: type === 'payout' ? 'Payout of your financing' : 'Payment toward your financing',
    };
    transactions.unshift(t);
    event('capital.financing_transaction.created', t);
    return t;
  }
  function pay(account, amount, reason, extra) {
    const s = summaries.get(account), offer = offers.get(s?.financing_offer);
    if (!offer || offer.status !== 'paid_out') return 0;
    const d = s.details, paid = Math.min(Math.round(amount), d.remaining_amount);
    if (paid <= 0) return 0;
    d.paid_amount += paid;
    d.remaining_amount -= paid;
    const p = d.current_repayment_interval;
    if (p) { p.paid_amount += paid; p.remaining_amount = Math.max(0, p.remaining_amount - paid); }
    record(account, offer, 'payment', reason, paid, extra);
    if (d.remaining_amount === 0) { d.current_repayment_interval = null; setStatus(offer, 'fully_repaid'); }
    return paid;
  }

  const sim = {
    now: () => now,
    advanceDays(days) { now += Math.round(days * DAY); },

    createOffer({account, amount, fee, rate, type = 'flex_loan', variant = 'celtic_us_loan', product = 'standard', currency = 'usd', replacementFor = null}) {
      const offer = {
        id: id('financingoffer'), object: 'capital.financing_offer', account, created: now, expires_after: now + 30 * DAY,
        disclaimer_variant: variant, financing_type: type, type, product_type: product, livemode: false, metadata: {}, status: 'undelivered',
        offered_terms: {advance_amount: amount, fee_amount: fee, withhold_rate: rate, currency, campaign_type: product === 'refill' ? 'repeat_user' : 'newly_eligible_user', previous_financing_fee_discount_rate: null},
        ...(replacementFor ? {replacement_for: replacementFor} : {}),
      };
      offers.set(offer.id, offer);
      if (replacementFor) {
        // As Stripe documents it: the new offer arrives delivered, and the old one ends as "replaced", or "rejected" after an application.
        const old = offers.get(replacementFor);
        old.status = old.status === 'accepted' ? 'rejected' : 'replaced';
        old.replacement = offer.id;
        offer.status = 'delivered';
      }
      event(replacementFor ? 'capital.financing_offer.replacement_created' : 'capital.financing_offer.created', offer);
      return clone(offer);
    },
    markDelivered(offerId) {
      const o = offers.get(offerId);
      mustBe(o, 'undelivered', 'delivered');
      o.status = 'delivered'; // no webhook is documented for this change
      return clone(o);
    },
    apply(offerId, amount) {
      const o = offers.get(offerId);
      mustBe(o, 'delivered');
      if (o.expires_after <= now) throw new Error('Offer has expired');
      const max = o.offered_terms.advance_amount, take = amount ?? max;
      if (!(take > 0 && take <= max)) throw new Error('Choose an amount up to the offer');
      o.accepted_terms = {advance_amount: take, fee_amount: Math.round(o.offered_terms.fee_amount * take / max), withhold_rate: o.offered_terms.withhold_rate, currency: o.offered_terms.currency, previous_financing_fee_discount_amount: null};
      setStatus(o, 'accepted');
    },
    reject(offerId) { const o = offers.get(offerId); mustBe(o, 'accepted'); setStatus(o, 'rejected'); },
    expire(offerId) { const o = offers.get(offerId); mustBe(o, 'undelivered', 'delivered'); o.expires_after = Math.min(o.expires_after, now); setStatus(o, 'expired'); },
    approve(offerId) {
      const o = offers.get(offerId);
      mustBe(o, 'accepted');
      // US, Canada and Australia: a refill first pays off the balance that is left, and the customer gets the difference.
      const before = summaries.get(o.account);
      const oldBalance = o.product_type === 'refill' && before?.details ? before.details.remaining_amount : 0;
      const t = o.accepted_terms;
      if (oldBalance >= t.advance_amount) throw new Error('A refill must be larger than the balance it pays off');
      if (oldBalance) pay(o.account, oldBalance, 'refill');
      const total = t.advance_amount + t.fee_amount;
      const minimum = o.financing_type === 'flex_loan' ? Math.ceil(total / 9) : 0; // made-up minimum for the demo: the contract sets the real one
      summaries.set(o.account, {
        object: 'capital.financing_summary', financing_offer: o.id, status: 'accepted',
        details: {
          currency: t.currency, advance_amount: t.advance_amount, fee_amount: t.fee_amount, withhold_rate: t.withhold_rate, paid_amount: 0, remaining_amount: total,
          advance_paid_out_at: now, repayments_begin_at: now, disclaimer_variant: o.disclaimer_variant,
          current_repayment_interval: minimum ? {due_at: now + 60 * DAY, paid_amount: 0, remaining_amount: minimum} : null,
        },
      });
      setStatus(o, 'paid_out');
      record(o.account, o, 'payout', undefined, t.advance_amount);
      return {received: t.advance_amount - oldBalance, paidOff: oldBalance, minimum};
    },
    /** A card sale on the platform. Withholding is a share of the full amount, taken shortly after. */
    sale(account, amount, {platformFee = 0} = {}) {
      const s = summaries.get(account), charge = id('ch');
      const withheld = pay(account, amount * (s?.details?.withhold_rate ?? 0), 'automatic_withholding', {linked_payment: charge, transaction: {charge}});
      const sale = {charge, account, amount, platformFee, withheld, refunded: false, at: now};
      sales.unshift(sale);
      return clone(sale);
    },
    /** Refunding a sale does not give the withheld part back. The business asks Stripe's support team for that. */
    refund(charge) {
      const sale = sales.find(s => s.charge === charge);
      if (!sale || sale.refunded) throw new Error('No sale to refund');
      sale.refunded = true;
      return clone(sale);
    },
    /** End of a 60-day period: Stripe debits any shortfall from the bank account. */
    closePeriod(account) {
      const p = summaries.get(account)?.details?.current_repayment_interval;
      if (!p) return {shortfall: 0};
      now = p.due_at;
      const shortfall = pay(account, p.remaining_amount, 'collection');
      const d = summaries.get(account).details;
      if (d.current_repayment_interval) d.current_repayment_interval = {due_at: now + 60 * DAY, paid_amount: 0, remaining_amount: Math.min(Math.ceil((d.advance_amount + d.fee_amount) / 9), d.remaining_amount)};
      return {shortfall};
    },

    // Reads, shaped like the Stripe API
    retrieveOffer(offerId) { const o = offers.get(offerId); if (!o) throw Object.assign(new Error('No such financing offer'), {statusCode: 404}); return clone(o); },
    listOffers(account) { return [...offers.values()].filter(o => o.account === account).reverse().map(clone); },
    summary(account) { return clone(summaries.get(account) ?? idle); },
    listTransactions(account) { return transactions.filter(t => t.account === account).map(clone); },
    sales(account) { return sales.filter(s => s.account === account).map(clone); },
  };
  return sim;
}
