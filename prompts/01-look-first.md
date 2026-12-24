We want to offer business financing to our customers with Stripe Capital for platforms. Do not change any code yet. Read our codebase and answer in one page, with file names for each answer:

1. Do we use Stripe Connect? Which Stripe API and SDK versions?
2. What dashboard do our connected accounts get: the full Stripe Dashboard, the Express Dashboard, or none (only our own screens)? Look for account type or controller settings where accounts are created.
3. Which charge type do we use: direct charges, destination charges, or separate charges and transfers?
4. Who covers a connected account's negative balance: Stripe or us? Look for controller.losses.payments (Accounts v1) or defaults.responsibilities.losses_collector (Accounts v2).
5. Do we calculate or trigger payouts ourselves, or does Stripe pay out automatically? If our code triggers them, is the payout schedule set to manual? If it is not, Stripe can pay out as well.
6. Which screens and reports show our customers their payouts, fees or balance? Capital withholding will change those numbers.
7. Which roles exist (owner, admin, staff)? Only someone who can apply should see an offer.
8. Which countries are our connected accounts in?
9. How do we send email, and where do we store who opted out?

Then read these pages and check your answers against them:
- https://docs.stripe.com/capital/how-capital-for-platforms-works
- https://docs.stripe.com/capital/getting-started
- https://docs.stripe.com/capital/connect-integration

Finish with: the simplest route that fits us (nothing to build, no-code, prebuilt screens, or API), what would break if we turned it on tomorrow, and the questions only a person can answer. Say "not found" where the code does not tell you. Do not guess.
