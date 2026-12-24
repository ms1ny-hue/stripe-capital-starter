// For platforms that work out payouts themselves. Capital withholding is a separate balance transaction,
// so adding up payments alone overstates what can be paid out.
// Source: https://docs.stripe.com/capital/reporting-and-reconciliation

// The financing money itself is paid out separately by Stripe, so it is never part of your payout.
const FINANCING_MONEY = new Set(['financing_payout', 'financing_payout_reversal']);

/**
 * A refill first pays off the old balance out of the new financing, so that payoff did not come from sales either.
 * List balance transactions with expand[]=data.source to see the reason.
 */
const isRefillPayoff = t => t.type === 'financing_paydown' && t.source?.details?.reason === 'refill';

/** transactions: balance transactions for one account and one currency. available: its available balance. */
export function safePayout({transactions, available}) {
  const currencies = new Set(transactions.map(t => t.currency));
  if (currencies.size > 1) throw new Error('Work out one currency at a time');
  let payments = 0, withheld = 0;
  for (const t of transactions) {
    if (FINANCING_MONEY.has(t.type) || isRefillPayoff(t)) continue;
    // financing_paydown is negative, financing_paydown_reversal is positive
    if (t.type === 'financing_paydown' || t.type === 'financing_paydown_reversal') withheld += t.net;
    else payments += t.net;
  }
  const expected = payments + withheld;
  // Never pay out more than Stripe says is available.
  return {payments, withheld, expected, payout: Math.max(0, Math.min(expected, available))};
}
