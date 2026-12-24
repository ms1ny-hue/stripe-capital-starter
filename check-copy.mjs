// Run: npm run check-copy -- path/to/copy.txt [US|UK|AU|CA] [page|email]
import {readFile} from 'node:fs/promises';
import {checkCopy} from './copycheck.mjs';

const [file, country = 'US', kind = 'page'] = process.argv.slice(2);
if (!file) { console.error('Usage: npm run check-copy -- <file> [US|UK|AU|CA] [page|email]'); process.exit(2); }
const {findings, missing, ok} = checkCopy(await readFile(file, 'utf8'), {country, kind});
for (const f of findings) console.log(`${f.level === 'block' ? 'CHANGE' : 'CHECK '}  "${f.phrase}"\n        Say: ${f.say}\n        Why: ${f.why}`);
for (const m of missing) console.log(`MISSING ${m}`);
console.log(ok ? 'This check found nothing. It does not know every rule. Send your copy to Stripe for review before you publish it.' : 'Fix these, then send the copy to Stripe for review.');
process.exit(ok ? 0 : 1);
