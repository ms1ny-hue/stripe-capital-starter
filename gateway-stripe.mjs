// The same calls as the sample gateway, made to a Stripe sandbox.
// The Capital API is a public preview, so this uses Stripe's public-preview SDK (see package.json).
import Stripe from 'stripe';

const COMPONENTS = {
  capital_financing_promotion: {enabled: true}, // the offer tile and the application
  capital_financing: {enabled: true}, // progress and payments after payout
};

/** @param {{key: string, platformUrl: string, options?: ConstructorParameters<typeof Stripe>[1]}} config */
export function createStripeGateway({key, platformUrl, options}) {
  if (!/^(sk|rk)_test_/.test(key ?? '') || key.includes('replace_me')) throw new Error('Set STRIPE_SECRET_KEY to a sandbox key (sk_test_... or rk_test_...). Live keys are refused.');
  const stripe = new Stripe(key, {maxNetworkRetries: 2, ...options});
  return {
    stripe,
    /** @param {string} id */
    retrieveOffer: id => stripe.capital.financingOffers.retrieve(id),
    /** @param {string} id */
    markDelivered: id => stripe.capital.financingOffers.markDelivered(id),
    /** @param {string} account */
    listOffers: async account => {
      const offers = [];
      for await (const offer of stripe.capital.financingOffers.list({connected_account: account, limit: 100})) offers.push(offer);
      return offers;
    },
    /** @param {string} account */
    summary: account => stripe.capital.financingSummaries.retrieve({}, {stripeAccount: account}),
    /** @param {string} account @param {'capital_financing_offer' | 'capital_financing_reporting'} type */
    link: async (account, type) => (await stripe.accountLinks.create({
      account, type,
      refresh_url: `${platformUrl}/capital/${type === 'capital_financing_offer' ? 'accept_offer' : 'reporting'}`,
      return_url: `${platformUrl}/`,
    })).url,
    /** For Stripe's prebuilt screens (embedded components). @param {string} account */
    accountSession: async account => (await stripe.accountSessions.create({account, components: COMPONENTS})).client_secret,
  };
}
