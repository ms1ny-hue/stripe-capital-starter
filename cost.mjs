// Run: npm run cost -- <amount> <fee> <payment rate %> <monthly card sales> [monthly change %]
// Example: npm run cost -- 20000 2000 15 20000
import {offerCost} from './calc.mjs';

const [advance, fee, rate, monthlySales, change = 0] = process.argv.slice(2).map(Number);
const usd = n => n.toLocaleString('en-US', {style: 'currency', currency: 'USD', maximumFractionDigits: 0});
try {
  const r = offerCost({advance, fee, rate: rate / 100, monthlySales, monthlyChange: change / 100});
  console.log(`Total to pay:        ${usd(r.total)}`);
  console.log(`Sales needed:        ${usd(r.salesNeeded)}`);
  console.log(`Withheld, month one: ${usd(r.withheldFirstMonth)}`);
  console.log(r.finished ? `Paid in about:       ${r.months.toFixed(1)} months\nNominal annualized cash-flow rate (daily IRR x 365): ${r.yearlyCost === null ? "unavailable" : Math.round(r.yearlyCost * 100) + "%"} (model estimate, not statutory APR)` : 'Not paid within 5 years at these sales.');
} catch (e) {
  console.error(`${e.message}\nUsage: npm run cost -- <amount> <fee> <payment rate %> <monthly card sales> [monthly change %]`);
  process.exit(2);
}
