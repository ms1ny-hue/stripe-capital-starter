// Opt-out links that work for someone who is not signed in, and that nobody can make for another customer.
// The link carries the account and a signature made with your own secret. Email scanners open links on their own,
// so the link only shows a page: the customer presses one button there.
import {createHmac, timingSafeEqual} from 'node:crypto';

const sign = (account, secret) => createHmac('sha256', secret).update(`capital-opt-out:${account}`).digest('base64url');

export const optOutToken = (account, secret) => `${account}.${sign(account, secret)}`;

/** The account a token belongs to, or null when the token is not one of ours. */
export function readOptOutToken(token, secret) {
  const at = String(token ?? '').lastIndexOf('.');
  if (at < 1) return null;
  const account = token.slice(0, at), given = Buffer.from(token.slice(at + 1)), real = Buffer.from(sign(account, secret));
  return given.length === real.length && timingSafeEqual(given, real) ? account : null;
}
