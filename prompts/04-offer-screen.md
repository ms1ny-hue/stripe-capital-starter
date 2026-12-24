Build the financing screen for our customers. Read https://docs.stripe.com/capital/api-integration and https://docs.stripe.com/capital/marketing first.

Work out the state on the server from the stored offers and, for active financing, from Stripe's financing summary for that account. Show one of these:

- Offer: status "delivered" and not expired. Show the amount as "up to", because the customer can choose less when they apply. Also show flat fee, total to pay, payment rate and expiry date.
- In review: status "accepted". Link to Stripe's application tracker.
- Not approved: the newest offer is "rejected" and nothing newer is open. Say it plainly, say who to write to, and do not guess a reason.
- Active: status "paid_out". Show paid, left to pay, payment rate and any minimum for the current period with its due date.
- Active with a refill offer: both of the above.
- Fully paid: keep past financing visible.
- Nothing to show: no offer. Do not advertise.

Rules:
1. Every state that mentions the financing shows the exact legal text for its offer's disclaimer_variant. Canada has two texts. Germany and France each have an English and a local one. Show all of them. If the variant is unknown, show no offer and log it.
2. Only an owner or admin may see an offer.
3. In the UK, France and Germany a customer can have two active financings at once. The financing summary covers only one, so work out the others from their transactions.
4. Use Stripe's approved words: "prequalified" not "preapproved", "pay" not "repay", "flat fee" not "interest", "financing" not "loan", "if approved" not "when approved".
5. Mention a minimum payment or a bank debit only for loans that have them, going by the offer's financing type and country. Never for a merchant cash advance: read https://docs.stripe.com/capital/mca-marketing-guidelines
6. Add GET /capital/accept_offer. This is the address our emails link to, so if nobody is signed in, send them to sign in and then back here. Check that this customer has an open offer, create a new Account Link of type capital_financing_offer with refresh_url pointing back to this route and return_url to our financing screen, and redirect.
7. Add the same for capital_financing_reporting, for offers that are accepted, paid out or fully paid. Account Links expire within minutes, so never store or email one.

Write tests for every state and for: expired offer, unknown legal variant, staff role, signed out, and another customer's account ID in the request.
