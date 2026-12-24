// What an offer costs, in plain arithmetic. No Stripe calls, no dependencies, runs in Node and in the browser.
// Every result is an estimate from the numbers you type in. Only the offer itself shows real terms.

export const DAYS_PER_MONTH = 365 / 12;
const MAX_DAYS = 365 * 5; // stop after five years and say "not paid within 5 years"

function requireNumber(name, value, {min = 0, max = Infinity, above = false} = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value > max || (above ? value <= min : value < min)) {
    throw new RangeError(`${name} must be a number ${above ? 'above' : 'of at least'} ${min}${max < Infinity ? ` and at most ${max}` : ''}`);
  }
}

/**
 * Simulate paying one financing through a share of daily card sales.
 * advance: money received. fee: flat fee. rate: share of sales withheld (0.15 = 15%).
 * monthlySales: card sales on Stripe per month. monthlyChange: growth or decline per month (0.02 = +2%).
 * minimum: optional minimum per period; periodDays: length of a period (60 for a US flex loan).
 */
export function offerCost({advance, fee, rate, monthlySales, monthlyChange = 0, minimum = 0, periodDays = 60}) {
  requireNumber('advance', advance, {above: true});
  requireNumber('fee', fee);
  requireNumber('rate', rate, {above: true, max: 1});
  requireNumber('monthlySales', monthlySales);
  requireNumber('monthlyChange', monthlyChange, {min: -0.99, max: 1});
  requireNumber('minimum', minimum);
  requireNumber('periodDays', periodDays, {min: 1});

  const total = advance + fee;
  const payments = []; // {day, amount} for the yearly-cost estimate
  const bankDebits = []; // shortfalls taken from the bank account
  const leftByDay = [total]; // what is still to pay at the end of each day, for a chart
  let left = total, day = 0, paidThisPeriod = 0;
  while (left > 0.005 && day < MAX_DAYS) {
    day += 1;
    const months = Math.floor((day - 1) / DAYS_PER_MONTH);
    const sales = (monthlySales / DAYS_PER_MONTH) * (1 + monthlyChange) ** months;
    let paid = Math.min(sales * rate, left);
    left -= paid;
    paidThisPeriod += paid;
    if (minimum > 0 && day % periodDays === 0) {
      const shortfall = Math.min(Math.max(minimum - paidThisPeriod, 0), left);
      if (shortfall > 0.005) {
        left -= shortfall;
        paid += shortfall;
        bankDebits.push({day, amount: shortfall});
      }
      paidThisPeriod = 0;
    }
    if (paid > 0) payments.push({day, amount: paid});
    leftByDay.push(Math.max(left, 0));
  }
  const finished = left <= 0.005;
  return {
    total,
    salesNeeded: total / rate,
    withheldFirstMonth: Math.min(monthlySales * rate, total),
    finished,
    days: finished ? day : null,
    months: finished ? day / DAYS_PER_MONTH : null,
    centsPerDollar: fee / advance,
    yearlyCost: finished ? yearlyCost(advance, payments) : null,
    bankDebits,
    leftByDay,
  };
}

/**
 * Questions to ask before taking any financing. keepPct: what the business keeps of each 100 in sales, after costs and
 * the owner's pay. extraSales: sales the money must bring in just to cover the fee. extraSalesAll: the same when the
 * money buys something that cannot be sold again, so the full total has to be earned. drain: how much of the money goes into making the
 * payments, because the payment rate is higher than what the business keeps.
 */
export function worthIt({advance, fee, rate, keepPct}) {
  requireNumber('keepPct', keepPct, {max: 100});
  const salesNeeded = (advance + fee) / rate, keep = keepPct / 100;
  return {
    extraSales: keep > 0 ? fee / keep : null,
    extraSalesAll: keep > 0 ? (advance + fee) / keep : null,
    perHundred: keepPct - rate * 100,
    drain: Math.max(0, (rate - keep) * salesNeeded),
  };
}

/**
 * Nominal annualized cash-flow rate: daily internal rate of return x 365.
 * This is how a flat fee can be compared with a loan quoted as a yearly rate. It is an estimate,
 * not a statutory APR disclosure.
 */
export function yearlyCost(advance, payments) {
  const paid = payments.reduce((sum, p) => sum + p.amount, 0);
  if (paid <= advance) return 0;
  const value = r => payments.reduce((sum, p) => sum + p.amount / (1 + r) ** p.day, 0);
  let low = 0, high = 1;
  while (value(high) > advance && high < 1e12) high *= 2;
  if (value(high) > advance) return null;
  for (let i = 0; i < 200; i++) {
    const mid = (low + high) / 2;
    if (value(mid) > advance) low = mid; else high = mid;
  }
  return ((low + high) / 2) * 365;
}

/** What is left from one sale on a direct charge. Stripe withholds from the full charge amount. */
export function saleSplit({amount, rate, platformFee = 0, processingFee = 0}) {
  requireNumber('amount', amount, {above: true});
  requireNumber('rate', rate, {max: 1});
  requireNumber('platformFee', platformFee);
  requireNumber('processingFee', processingFee);
  const withheld = amount * rate;
  return {withheld, platformFee, processingFee, keeps: amount - withheld - platformFee - processingFee};
}

/**
 * What a program could bring in. sharePct comes from your own contract: Stripe does not publish one.
 * This assumes the share is a percentage of the amount financed. Check what your contract applies it to.
 */
export function platformEstimate({eligibleAccounts, acceptPct, averageAdvance, sharePct}) {
  requireNumber('eligibleAccounts', eligibleAccounts);
  requireNumber('acceptPct', acceptPct, {max: 100});
  requireNumber('averageAdvance', averageAdvance);
  requireNumber('sharePct', sharePct, {max: 100});
  const accepted = eligibleAccounts * (acceptPct / 100);
  const financed = accepted * averageAdvance;
  return {accepted, financed, earnings: financed * (sharePct / 100)};
}
