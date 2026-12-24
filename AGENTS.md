# For AI coding tools

- Sandbox only. Never add support for live keys here.
- `npm test` and `npm run typecheck` must pass. The sample demo must run with no keys.
- Customer-facing words follow Stripe's published wording rules. Run `npm run check-copy` on new copy.
- Never show or email an offer without the legal text for its `disclaimer_variant`.
- Amounts are whole minor units (cents). `calc.mjs` is the exception: it takes plain dollars.
- The connected account ID comes from the session, never from the request.
