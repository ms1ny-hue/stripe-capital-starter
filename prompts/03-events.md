Add a webhook handler for Stripe Capital. Read https://docs.stripe.com/capital/api-integration first. The Capital API is a public preview: install stripe@public-preview and pin the exact version.

Capital events go to our platform account's webhook endpoint, not to a Connect endpoint. Handle every type that starts with capital.financing_offer. and also capital.financing_transaction.created.

Rules:
1. Verify the signature on the raw request body. Answer 400 if it fails.
2. Save the event with its ID under a unique constraint, answer 200 at once, and do the work in a background job that retries. If we have no job queue, do the work first and answer 5xx when it fails, so that Stripe sends the event again.
3. Mark an event as done only after its work is finished. A repeated event changes nothing.
4. For offer events, use the event only as a signal. Read the offer again from Stripe by its ID and store that, because events can arrive late, twice or out of order. Work on one offer at a time, with a lock per offer ID.
5. For transaction events, store the transaction by its ID, then read its offer again.
6. Store offers with: Stripe offer ID (unique), connected account ID, status, offered terms, accepted terms, financing type, product type, disclaimer variant, expiry, replacement and replacement-for IDs. Keep amounts as whole minor units.
7. A replacement offer replaces the earlier one. Refresh both.
8. Ignore live-mode events until we launch, and answer 200 for types we do not use.

Use our existing database, migrations and test style. Write tests for: a forged signature, the same event ten times at once, events in reverse order, a failure halfway followed by a retry, and a replacement offer.
