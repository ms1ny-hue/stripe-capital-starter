// The offer notice your platform sends when you use the API route. Wording follows Stripe's published guidelines,
// but Stripe must still review your version before you send it to anyone.
import {disclaimerFor, supportFor, COMPLAINTS} from './disclaimers.mjs';
import {formatMoney, minimumNote, termsOf} from './offers.mjs';

// Stripe asks platforms that send their own offer emails to blind-copy this address on every one.
// Source: https://docs.stripe.com/capital/api-integration
export const STRIPE_BCC = 'capital-offers@stripe.com';

/** optOutUrl must work without signing in: see optout.mjs. */
export function offerNotice({offer, customer, platform, optOutUrl}) {
  if (!optOutUrl) throw new Error('No opt-out link. Not sending.');
  const disclaimer = disclaimerFor(offer);
  if (!disclaimer) throw new Error(`No approved disclaimer for ${offer.disclaimer_variant}. Not sending.`);
  const terms = termsOf(offer);
  if (!terms) throw new Error(`Offer ${offer.id} has no terms. Not sending.`);
  if (!customer.email) throw new Error(`No email address for ${offer.account}.`);
  const show = n => formatMoney(n, terms.currency);
  const expires = new Date(offer.expires_after * 1000).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
  return {
    to: customer.email,
    bcc: STRIPE_BCC,
    subject: `${customer.name}: you’re prequalified for up to ${show(terms.advance_amount)} in business financing`,
    text: [
      `Hi ${customer.contact ?? customer.name},`,
      '',
      `${customer.name} is prequalified for financing through ${platform.name}, offered through Stripe Capital.`,
      '',
      `Amount: up to ${show(terms.advance_amount)}`,
      `Flat fee: ${show(terms.fee_amount)}`,
      `Total to pay: ${show(terms.advance_amount + terms.fee_amount)}`,
      `Payment rate: ${percent(terms.withhold_rate)} of your sales on ${platform.name}`,
      `Open until: ${expires}`,
      '',
      `You pay your financing through a portion of your daily sales. In a slower week that portion is a smaller amount. ${minimumNote(offer) ?? ''}`.trim(),
      '',
      // A stable address on your own site. Stripe's application links expire within minutes, so never email one.
      `See your offer: ${platform.url}/capital/accept_offer`,
      '',
      `Questions about your financing: ${supportFor(offer)}. Complaints: ${COMPLAINTS}.`,
      '',
      disclaimer,
      '',
      'This is an advertisement.',
      `${platform.name}, ${platform.address}`,
      `Stop receiving financing emails: ${optOutUrl}`,
    ].join('\n'),
  };
}

export function percent(rate) {
  return `${Number((rate * 100).toFixed(2))}%`;
}
