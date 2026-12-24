// Stripe's prebuilt screens (embedded components), loaded with your sandbox keys.
import {loadConnectAndInitialize} from '/connect-js/pure.js';

const problem = document.getElementById('problem');
const fail = message => { problem.textContent = message; problem.hidden = false; };
const {mode, publishableKey} = await (await fetch('/api/config')).json();

if (mode !== 'sandbox') fail('This page needs a Stripe sandbox. Stop the demo, fill in .env and run: npm run sandbox');
else if (!/^pk_test_/.test(publishableKey ?? '') || publishableKey.includes('replace_me')) fail('Set STRIPE_PUBLISHABLE_KEY in .env to your sandbox key (pk_test_...).');
else {
  const connect = loadConnectAndInitialize({
    publishableKey,
    // Called again whenever the session runs out, so always ask the server for a new one.
    fetchClientSecret: async () => {
      const res = await fetch('/api/account-session', {method: 'POST', headers: {'x-demo': '1'}});
      const body = await res.json();
      if (!res.ok) { fail(body.error); throw new Error(body.error); }
      return body.clientSecret;
    },
    appearance: {variables: {colorPrimary: '#0a6b4f'}},
  });
  const promotion = connect.create('capital-financing-promotion');
  promotion.setOnLoadError(({error}) => fail(error.message));
  // Hide the tile when there is no offer, so it never advertises to someone who is not eligible.
  promotion.setOnEligibleFinancingOfferLoaded(({productType}) => { document.getElementById('promotion').hidden = productType === 'none'; });
  document.getElementById('promotion').append(promotion);
  const financing = connect.create('capital-financing');
  financing.setOnLoadError(({error}) => fail(error.message));
  document.getElementById('financing').append(financing);
}
