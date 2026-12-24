// Turns Stripe's financing offers into what one customer should see. Pure functions, no Stripe calls.
import {disclaimerFor, supportFor} from './disclaimers.mjs';

const DONE = new Set(['fully_repaid', 'completed']);
const CLOSED = new Set(['expired', 'canceled', 'rejected', 'replaced', 'revoked']);

/** An offer is open only if it was delivered and has not expired. */
export function isOpen(offer, now) {
  return offer.status === 'delivered' && offer.expires_after > now;
}

/** Terms to show: what the customer accepted, or what was offered. */
export function termsOf(offer) {
  return offer.accepted_terms ?? offer.offered_terms ?? null;
}

/**
 * What to show for one connected account.
 * offers: its financing offers. summary: its financing summary, or null. now: unix seconds.
 * A customer can have an active financing and a new offer at once (a refill), and in the UK, France
 * and Germany two active financings at once, so "offer", "review" and "active" are separate.
 */
export function customerView({offers, summary = null, now, canApply = true}) {
  const newest = [...offers].sort((a, b) => b.created - a.created);
  const review = newest.find(o => o.status === 'accepted') ?? null;
  const active = newest.filter(o => o.status === 'paid_out');
  const past = newest.filter(o => DONE.has(o.status));
  const open = review ? null : newest.find(o => isOpen(o, now)) ?? null;

  // Never show an offer without its legal text, and show offers only to someone who can apply.
  const disclaimer = open ? disclaimerFor(open) : null;
  const showOffer = Boolean(open && disclaimer && canApply);
  // Say so when an application was not approved, until something newer happens.
  const declined = !review && !showOffer && !active.length && newest[0]?.status === 'rejected' ? newest[0] : null;
  // The legal text belongs on every screen that mentions the financing, not only on the offer.
  const about = (showOffer && open) || review || active[0] || declined || past[0] || null;
  return {
    screen: showOffer ? (active.length ? 'active_with_offer' : 'offer') : review ? 'in_review' : active.length ? 'active' : declined ? 'not_approved' : past.length ? 'paid' : 'none',
    legal: about ? disclaimerFor(about) : null,
    support: about ? supportFor(about) : null,
    offer: showOffer ? {id: open.id, refill: open.product_type === 'refill', ...money(termsOf(open)), expiresAt: open.expires_after, minimum: minimumNote(open)} : null,
    review: review ? {id: review.id, ...money(termsOf(review))} : null,
    active: active.map(o => ({id: o.id, ...money(termsOf(o))})),
    // The summary covers one financing. With two active at once, show each from its own transactions instead.
    progress: active.length === 1 && summary?.details ? progress(summary.details) : null,
    past: past.map(o => ({id: o.id, ...money(termsOf(o))})),
    hiddenReason: open && !showOffer ? (disclaimer ? 'viewer_cannot_apply' : 'no_approved_disclaimer') : null,
    closed: newest.filter(o => CLOSED.has(o.status)).map(o => ({id: o.id, status: o.status})),
  };
}

/**
 * What to say about minimum payments. Only for loans that have one and debit the bank account for a shortfall.
 * Never mention minimums or bank debits for a cash advance: it has neither.
 * Source: https://docs.stripe.com/capital/how-capital-for-platforms-works
 */
export function minimumNote(offer) {
  const type = offer.financing_type ?? offer.type ?? '', variant = offer.disclaimer_variant ?? '';
  const days = type === 'fixed_term_loan' ? 7 : /^fundbox_/.test(variant) ? 30 : type === 'flex_loan' ? 60 : null;
  return days ? `There is a minimum payment every ${days} days. If the amount paid through your sales is less than the minimum, the rest is debited from your bank account.` : null;
}

function money(terms) {
  if (!terms) return {};
  return {amount: terms.advance_amount, fee: terms.fee_amount, total: terms.advance_amount + terms.fee_amount, rate: terms.withhold_rate, currency: terms.currency};
}

function progress(d) {
  const total = d.paid_amount + d.remaining_amount;
  return {
    paid: d.paid_amount, remaining: d.remaining_amount, total,
    share: total ? d.paid_amount / total : 0,
    rate: d.withhold_rate, currency: d.currency,
    period: d.current_repayment_interval ? {dueAt: d.current_repayment_interval.due_at, paid: d.current_repayment_interval.paid_amount ?? 0, remaining: d.current_repayment_interval.remaining_amount} : null,
  };
}

export function formatMoney(minor, currency = 'usd') {
  const c = currency.toUpperCase();
  const digits = new Intl.NumberFormat('en-US', {style: 'currency', currency: c}).resolvedOptions().maximumFractionDigits;
  const value = minor / 10 ** digits;
  return new Intl.NumberFormat('en-US', {style: 'currency', currency: c, minimumFractionDigits: Number.isInteger(value) ? 0 : digits}).format(value);
}
