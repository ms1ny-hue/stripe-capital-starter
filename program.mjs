// The heart of the integration: what your platform does when Stripe tells it something happened.
// Five rules, each one tested in test.mjs:
//  1. Trust an event only after its signature checks out.
//  2. Re-read the offer from Stripe. Events can arrive late, twice or out of order; the API has the current state.
//  3. One notice per offer, however many times the event arrives.
//  4. Tell Stripe an offer was delivered only after the notice really went out.
//  5. If anything fails, answer with an error so Stripe sends the event again.
import {offerNotice} from './email.mjs';

export function createProgram({gateway, store, customers, platform, sendEmail, optOutUrl, verify, now = () => Math.floor(Date.now() / 1000), log = console.error}) {
  // One event at a time, so two copies cannot both send an email. With several servers, use a database lock per offer.
  // Stripe wants a fast answer: in production, save the event, answer 200, and do this work in a background job.
  let queue = Promise.resolve();

  async function deliver(offer) {
    // Offers for customers who opted out of email are shown inside the product instead: see showInProduct.
    // Replacement offers arrive already "delivered", so they get no notice from here. Stripe's docs say Stripe emails
    // the customer after a counteroffer. Ask Stripe who sends what before you turn replacements on.
    const customer = customers.get(offer.account);
    if (!customer || offer.status !== 'undelivered' || offer.expires_after <= now()) return;
    const notice = await store.notice(offer.id);
    if (!notice.sentAt) {
      if (customer.emailOptOutAt) return;
      const mail = offerNotice({offer, customer, platform, optOutUrl: optOutUrl(offer.account)});
      // If the server stops between these two lines, a retry sends the email again. Give your email service
      // the offer ID as its idempotency key to close that gap.
      await sendEmail(mail, {idempotencyKey: offer.id});
      await store.saveNotice(offer.id, {sentAt: now(), mail}); // keep what was sent: Stripe asks for 5 years of records
    }
    await markDelivered(offer);
  }
  async function markDelivered(offer) {
    await store.saveOffer(await gateway.markDelivered(offer.id));
    await store.saveNotice(offer.id, {deliveredAt: now()});
  }

  async function handleEvent(event) {
    if (event.livemode) return {status: 200, body: 'Ignored: live mode (this starter is sandbox only)'};
    if (await store.hasSeen(event.id)) return {status: 200, body: 'Ignored: already handled'};
    const object = event.data.object;
    if (event.type.startsWith('capital.financing_offer.')) {
      const offer = await gateway.retrieveOffer(object.id);
      await store.saveOffer(offer);
      // A replacement makes the earlier offer out of date, so refresh that one too.
      if (offer.replacement_for) await store.saveOffer(await gateway.retrieveOffer(offer.replacement_for));
      if (event.type === 'capital.financing_offer.created' || event.type === 'capital.financing_offer.replacement_created') await deliver(offer);
    } else if (event.type === 'capital.financing_transaction.created') {
      await store.saveTransaction(object);
    } else {
      return {status: 200, body: 'Ignored: event type not used'};
    }
    await store.markSeen(event.id);
    return {status: 200, body: 'ok'};
  }

  function handleWebhook(rawBody, signature) {
    let event;
    try { event = verify(rawBody, signature); }
    catch { return Promise.resolve({status: 400, body: 'Invalid signature'}); }
    const run = queue.then(() => handleEvent(event)).catch(e => {
      log(`Event ${event.id} failed: ${e.message}`);
      return {status: 503, body: 'Try again'};
    });
    queue = run;
    return run;
  }

  return {
    handleWebhook,
    /** Call when someone who can apply opens the financing screen. Showing the offer there also counts as delivery. */
    async showInProduct(account) {
      for (const offer of await store.offersFor(account)) {
        if (offer.status === 'undelivered' && offer.expires_after > now()) await markDelivered(offer);
      }
    },
    /** A fresh application link, made only for the signed-in customer's own open offer. */
    async applicationLink(account) {
      const offers = await gateway.listOffers(account);
      if (!offers.some(o => o.status === 'delivered' && o.expires_after > now())) return null;
      return gateway.link(account, 'capital_financing_offer');
    },
    /** Stripe's own page with the application tracker, balance, payments and contract. Null when there is nothing to track. */
    async reportingLink(account) {
      const offers = await gateway.listOffers(account);
      if (!offers.some(o => ['accepted', 'paid_out', 'fully_repaid', 'completed'].includes(o.status))) return null;
      return gateway.link(account, 'capital_financing_reporting');
    },
  };
}
