Send our customers a notice when Stripe creates a financing offer. Read https://docs.stripe.com/capital/marketing, https://docs.stripe.com/capital/regulatory-compliance and https://docs.stripe.com/capital/servicing first.

1. When capital.financing_offer.created arrives and the offer is still "undelivered", send one email to the account's owner.
2. Blind-copy the address that Stripe's API guide names for offer emails on every one. In tests, use a mail catcher and leave that address out.
3. Include amount (as "up to"), flat fee, total to pay, payment rate, expiry, the exact legal text for the offer's disclaimer_variant, the support address for the customer's country, where to send a complaint, our postal address, a line saying it is an advertisement, and an opt-out link.
   Mention a minimum payment or a bank debit only for loans that have them, never for a merchant cash advance: https://docs.stripe.com/capital/mca-marketing-guidelines
4. Link to our own /capital/accept_offer page, never to a Stripe Account Link.
5. After the email was sent, call mark_delivered for the offer. If sending fails, do not call it. If only mark_delivered fails, the retry must not send a second email. Give the email service the offer ID as its idempotency key, so that a crash halfway cannot send two.
6. The opt-out link must work without signing in. Sign it, so that nobody can opt out another customer, and ask for one button press, because email scanners open links. Store the date and time. Someone who opted out gets no email: show them the offer in the product instead, and mark it delivered when they see it.
7. Do not choose who gets an offer. Every eligible account must be told, and picking favorites can break fair-lending law.
8. Replacement offers (US only, off until we ask Stripe) arrive already "delivered". Do not email them until Stripe confirms who sends that notice.
9. Keep a copy of every email we send for five years.

Put the wording in one template file so that we can send it to Stripe for review. Keep sending switched off behind a setting until Stripe approves it, and when it is switched on, send notices for offers that are still undelivered and not expired. If we have no email service yet, build the template and a test sender, and tell me what to choose. Write tests for each rule.
