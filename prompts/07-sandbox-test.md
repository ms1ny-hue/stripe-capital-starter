Write a test script that a person can follow in a Stripe sandbox, then help me run it. Read these first:
- https://docs.stripe.com/capital/testing
- https://docs.stripe.com/capital/api-integration
- https://docs.stripe.com/capital/refills
- https://docs.stripe.com/capital/replacements

Make a table with: step, where to click or what to run, what we should see, which event should arrive, and a pass/fail box. Cover:
1. Create an undelivered offer, receive capital.financing_offer.created, send the notice, see the offer become delivered. Stripe's pages disagree on whether this works in a sandbox. If it does not, create the offer as delivered and test the notice on its own.
2. Open the offer in our product as the owner. As staff, see nothing.
3. Apply, and receive capital.financing_offer.accepted.
4. Approve and disburse in the Dashboard, and receive capital.financing_offer.paid_out.
5. Take a test payment and see the withholding in our reports.
6. Fully pay the financing in the Dashboard, and receive capital.financing_offer.fully_repaid.
7. Expire an offer, and see it disappear from our product.
8. Reject an application, and see our "not approved" screen. If you cannot find the menu item in the docs, say so and let me look in the Dashboard.
9. Create a refill offer and, in the US, a replacement offer.
10. Stop our server, create an offer, start the server, use "Resend" on the event in the Dashboard, and see it handled once.

Send test mail to a mail catcher, and leave Stripe's blind-copy address out of it. Stripe's docs say reversals and cancellations cannot be simulated. List those as untested, with the unit tests that cover them instead. Never use a live key.
