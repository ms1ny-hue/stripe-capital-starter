# Explore a platform financing integration

A small, tested starter for software platforms that want to offer business financing with [Stripe Capital](https://docs.stripe.com/capital/how-capital-for-platforms-works). See the whole journey, from first offer to last payment, on sample data. An optional sandbox adapter is included, but real Stripe sandbox behavior has not been verified.

The demo displays a fictional offer with its flat fee, total and example disclosure text.

## Try it in one minute

You need [Node.js](https://nodejs.org) 22.9 or newer. No Stripe account, no keys, no database.

```
npm ci --ignore-scripts
npm run demo
```

Open http://localhost:4242 and press the buttons. You play Stripe, the customer and time passing. The page shows what the customer sees and which events your system receives.

## What is inside

| File | What it does |
| --- | --- |
| `program.mjs` | What to do when Stripe creates, approves, pays out or closes an offer |
| `offers.mjs` | Turns offers into the one screen a customer should see |
| `email.mjs` | The offer notice, with cost, legal text and opt-out |
| `optout.mjs` | Opt-out links that work without signing in |
| `payouts.mjs` | Keeps payouts right once part of each sale is withheld |
| `calc.mjs` | What an offer costs, including a modeled nominal annualized cash-flow rate (daily IRR x 365), not statutory APR |
| `copycheck.mjs` | Flags selected wording for a separate review |
| `gateway-stripe.mjs` | The real Stripe calls |
| `sim.mjs` | The stand-in for Stripe that runs the demo |
| `prompts/` | Eight prompts to build this into your own product with an AI coding tool |

Two small tools run on their own:

```
npm run cost -- 20000 2000 15 20000
npm run check-copy -- my-page.txt US page
```

The first asks: what does a 20,000 offer with a 2,000 fee cost a business that pays 15% of 20,000 in monthly card sales? The second checks your marketing copy before you send it to Stripe.

## The behaviors this example illustrates

1. Trust an event only after its signature checks out.
2. Read the offer again from Stripe each time. Events can arrive late, twice or out of order.
3. Send one notice per offer.
4. Tell Stripe an offer was delivered only after the notice went out.
5. Never show an offer without its legal text, and only to someone who can apply. Every later screen carries that text too.
6. Make application links on demand. They expire within minutes, so never email one.
7. Never pay out more than Stripe's available balance.

## Use your own Stripe sandbox

1. In the Stripe Dashboard, create a sandbox with Connect turned on and open the **Capital** page.
2. Choose **Activate no-code integration**. In a sandbox this only turns on testing.
3. Choose **Create** to make an offer. Leave the connected account blank and Stripe makes one for you. Copy its `acct_` ID.
4. Copy `.env.example` to `.env` and fill it in.
5. Run `stripe listen --forward-to localhost:4242/webhook` with the [Stripe CLI](https://docs.stripe.com/stripe-cli), and put the secret it prints in `.env`.
6. Run `npm run sandbox`, then create a second offer for the same account and watch it arrive.
7. Open http://localhost:4242/embedded for Stripe's own prebuilt screens.

Stripe's steps can change: its [testing page](https://docs.stripe.com/capital/testing) is the reference.

## What was tested, and what was not

- **Tested:** 51 automated tests cover the cost math, wording checks, screens, notices, event handling and payouts. The Stripe calls are checked against Stripe's own SDK types and against a local server that records each request.
- **Not tested:** this starter has not been run against a real Stripe sandbox. The Capital API is a public preview, so names and fields can change.
- **Simplified:** the stand-in uses a made-up minimum payment. The real one is in each financing agreement.

## Local-only boundaries

This program listens on loopback. The demo has shared in-memory identity, a role switch, and a mock outbox. Do not expose it to a network, tunnel, or other users, or enter real merchant data. The role switch is illustrative, not authentication. The sandbox mode can make sandbox API mutations when deliberately enabled. No email is sent; the outbox and delivery state illustrate sequencing only. Restart clears stored state.

## Before adapting for production

This is an educational implementation sketch, not a finished product. Embedded disclosure text and copy rules are examples for the documented variants; review current program and country-specific terms before reuse. You still need sign-in, a database with unique keys on event and offer IDs, a real email service, a background job for events, a fixed `OPT_OUT_SECRET`, confirmation of applicable Stripe program-specific review requirements, live access to the offers API, and advice from your own lawyer.

Independent educational software. Not affiliated with or endorsed by Stripe. Not legal, lending or financial advice. The businesses and amounts are made up.

MIT License.
