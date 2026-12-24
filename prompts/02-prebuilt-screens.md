Add Stripe Capital's prebuilt screens (Connect embedded components) to our app. Read these pages first and follow them where they differ from this prompt:
- https://docs.stripe.com/capital/embedded-component-integration
- https://docs.stripe.com/capital/promotional-tile
- https://docs.stripe.com/connect/supported-embedded-components/capital-financing

These screens are a public preview. The normal releases of Stripe's packages do not include them, so install stripe@public-preview and @stripe/connect-js@preview, and pin the exact versions.

Build:
1. A server route that creates an Account Session for the signed-in customer's connected account, with capital_financing_promotion and capital_financing enabled. Take the account ID from our own session, never from the request. Only the owner or an admin may call it. Return only the client secret, and never cache it.
2. On our dashboard home page, the promotion component with the "banner" layout. Hide its container when onEligibleFinancingOfferLoaded reports "none".
3. On our payouts page, the financing component, so customers can see progress and pay.
4. A clear message if a component fails to load.

For staff, leave the components out of the page completely. If we have no home page or payouts page, create the smallest one that works and tell me.

Keep to sandbox keys and refuse to start with a live key. Add no text of our own about financing: any wording around the components needs Stripe's review. Write tests for the server route: right account, wrong role, not signed in, Stripe error. Then list what you could not test without a Stripe sandbox.
