// A first filter for marketing copy, built from the wording table Stripe publishes for Capital:
// https://docs.stripe.com/capital/marketing (read December 24, 2026).
// It finds known problem phrases. It cannot approve anything: Check applicable Stripe program requirements and seek review before publishing.
import {DISCLAIMERS} from './disclaimers.mjs';

// block: Stripe lists the phrase as prohibited. check: allowed only in some cases, or an absolute claim you must be able to prove.
export const RULES = [
  {id: 'interest', level: 'block', find: /\b(?:interest(?:\s+rates?)?|APR|annual percentage rate)\b/gi, say: 'flat fee, financing fee, or payment rate', why: 'The cost is a flat fee, not interest. Yearly-rate wording has its own legal rules, so leave it to Stripe’s own screens.'},
  {id: 'preapproved', level: 'block', find: /\bpre-?\s?approv(?:ed|al)\b/gi, say: 'prequalified', why: 'An offer is not an approval. Stripe still reviews every application.'},
  {id: 'repay', level: 'block', find: /\b(?:re-?pay(?:ment|ments|ing|s)?|repaid|pay(?:ing)?\s+(?:it|them|this|the financing|the money)?\s*back|paid\s+back)\b/gi, say: 'pay, payment, paid', why: 'Stripe asks for “pay”, not “repay”.'},
  {id: 'loan', level: 'block', find: /\bloans?\b/gi, say: 'financing, business financing', why: 'Some offers are merchant cash advances, which are not loans.'},
  {id: 'when-approved', level: 'block', find: /\b(?:when|once|after)\s+(?:you(?:’|')?re\s+|you\s+are\s+)?approved\b/gi, say: 'if approved', why: 'Approval is never certain.'},
  {id: 'instant', level: 'block', find: /\b(?:instant(?:ly)?|tomorrow|immediate(?:ly)?\s+(?:funds|funding|access|cash)|right away|same[- ]day|next (?:business )?day|in (?:1|one|2|two) (?:business )?days?)\b/gi, unless: /\btypically in 2 business days\b/i, say: 'typically in 2 business days, or as soon as 2 business days', why: 'Funding time varies.'},
  {id: 'no-credit-check', level: 'block', find: /\bno (?:personal )?credit checks?\b/gi, say: 'Applying might require a personal credit check, but this won’t affect your personal credit score (US wording)', why: 'Stripe lists this phrase as prohibited. Cash advances include a soft credit check of the owner.'},
  {id: 'affect-credit', level: 'block', find: /\b(?:won(?:’|')t|doesn(?:’|')t|does not|will not) (?:affect|impact|hurt) your credit\b/gi, say: 'won’t affect your personal credit score', why: 'Business credit records can still change.'},
  {id: 'no-paperwork', level: 'block', find: /\bno (?:applications?|paperwork)\b/gi, say: 'a short application', why: 'Businesses do apply. If you mention ease, pair it with “All financing applications are subject to review prior to approval.”'},
  {id: 'whenever', level: 'block', find: /\b(?:on your (?:own )?schedule|at any time|any time you (?:like|want)|whenever you (?:like|want)|only pay when you get paid|pay it off in pieces)\b/gi, say: 'pay through a portion of your daily sales', why: 'Loans can carry a minimum payment in each period.'},
  {id: 'guarantee', level: 'block', find: /\b(?:guaranteed?|you(?:(?:’|')?ll| will| already)? qualif(?:y|ied)|you(?:(?:’|')re| are| will be) eligible|automatically (?:eligible|qualify|qualified)|everyone (?:qualifies|is eligible)|all (?:businesses|customers) (?:qualify|are eligible))\b/gi, say: 'prequalified, or “see if you have an offer”', why: 'Not every business is eligible.'},
  {id: 'compare', level: 'block', find: /\b(?:better|lower|cheaper|faster|easier)\b[^.!?]{0,40}\bthan\b[^.!?]{0,20}\b(?:banks?|lenders?|loans?|credit cards?|competitors?|other(?:s| financing| providers?))\b/gi, say: 'what this financing does, with no comparison', why: 'Stripe does not allow comparisons with other lenders or products.'},
  {id: 'scan', level: 'block', find: /\bscan to view (?:your |the )?offers?\b/gi, say: 'scan to see what’s available', why: 'Not everyone who scans has an offer.'},
  {id: 'consumer', level: 'block', find: /\bconsumer financing\b/gi, say: 'business financing', why: 'This money is for business use only.'},
  {id: 'paycheck', level: 'block', find: /\bpaychecks?\b/gi, say: 'a portion of your daily sales', why: 'Payments come from business sales.'},
  {id: 'high-rate', level: 'block', find: /\b(?:high|low)[- ]rates?\b/gi, say: 'payment rate, flat fee', why: 'Rate wording suggests interest.'},
  {id: 'borrow-more', level: 'block', find: /\beligible to borrow\b/gi, say: 'steps to streamline your evaluation', why: 'Do not suggest that a customer can raise the amount.'},
  {id: 'financing-from', level: 'block', find: /\bfinancing from\b/gi, say: 'financing through', why: 'You are not the lender.'},
  {id: 'offer-from', level: 'block', find: /\boffers? from (?!\$?\d)\S+/gi, say: 'offer through Stripe Capital', why: 'The financing comes from Stripe’s financial partners.'},
  {id: 'powered-by', level: 'block', find: /\bpowered by stripe capital\b/gi, say: 'powered through Stripe Capital', why: 'Stripe’s own wording rule.'},
  {id: 'personal-use', level: 'block', find: /\b(?:personal (?:expenses|bills|needs)|household|groceries|any of your needs|anything you (?:need|want))\b/gi, say: 'financing for business needs', why: 'The money is for business use only.'},
  {id: 'low-risk', level: 'block', find: /\b(?:low[- ]risk|risk[- ]free|no downsides?|no risk)\b/gi, say: 'say what it costs and what happens in a slow month', why: 'Financing carries risk for the business that takes it.'},
  {id: 'responsible', level: 'block', find: /\bresponsible (?:lending|financing)\b/gi, say: 'a straightforward, integrated process', why: 'It suggests nobody can fall behind.'},
  {id: 'short-term', level: 'block', find: /\bshort[- ]term business expenses\b/gi, say: 'immediate or ongoing business expenses', why: 'Stripe’s own wording rule.'},
  {id: 'afford', level: 'block', find: /\bmore than you can afford\b/gi, say: 'takes into account transaction amounts that you’ve demonstrated you can pay', why: 'It promises something underwriting cannot promise.'},
  {id: 'absolute', level: 'check', find: /\b(?:best|number one|#1|always|never|only|every|all businesses|free)\b/gi, say: 'a claim you can prove', why: 'One exception makes an absolute claim false. Keep proof on file.'},
  {id: 'pay-when-paid', level: 'check', find: /\bpay when you get paid\b/gi, say: 'keep it next to “pay your financing through a portion of your daily sales”', why: 'Stripe allows it only close to that phrase.'},
];

const PARTNERS = {
  US: [/celtic bank/i, /lead bank/i, /youlend/i, /subject to review prior to approval/i],
  UK: [/youlend/i, /subject to review prior to approval/i],
  AU: [/fundbox/i],
  CA: [/fundbox/i, /stripe receives a fee from fundbox/i, /minimum amount due each payment period/i],
};
const OFFICIAL = [...new Set(Object.values(DISCLAIMERS).flat())].map(normalize);

function normalize(text) {
  return text.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();
}

/**
 * Check a piece of copy. country: US, UK, AU, CA. kind: 'page' or 'email'.
 * Returns {findings: [{level, phrase, say, why}], missing: [string], ok}.
 */
export function checkCopy(text, {country = 'US', kind = 'page'} = {}) {
  const whole = normalize(String(text ?? ''));
  // The required disclaimers contain words like "loans", so remove them before looking for problems.
  const body = OFFICIAL.reduce((t, d) => t.split(d).join(' '), whole);
  const findings = [];
  const seen = new Set();
  for (const rule of RULES) {
    for (const match of body.matchAll(rule.find)) {
      const around = body.slice(Math.max(0, match.index - 20), match.index + match[0].length + 20);
      if (rule.unless?.test(around)) continue;
      const key = `${rule.id}:${match[0].toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({id: rule.id, level: rule.level, phrase: match[0], say: rule.say, why: rule.why});
    }
  }
  const missing = [];
  const needed = PARTNERS[country];
  if (!needed) throw new RangeError(`No checks for country ${country}. Use US, UK, AU or CA.`);
  if (whole && !needed.every(p => p.test(whole))) missing.push(`The required ${country} disclaimer, which names the financing partners`);
  if (whole && kind === 'email') {
    if (!/advertisement|solicitation/i.test(whole)) missing.push('A line that says this is an advertisement');
    if (!/unsubscribe|opt[- ]?out|stop receiving/i.test(whole)) missing.push('A clear way to opt out');
    if (!/\b\d{1,6}\s+[A-Z][\w.' ]+.*\b[A-Z]{1,2}\d?[A-Z0-9 -]*\d{3,5}\b/.test(whole)) missing.push('Your physical business address');
  }
  return {findings, missing, ok: Boolean(whole) && missing.length === 0 && !findings.some(f => f.level === 'block')};
}
