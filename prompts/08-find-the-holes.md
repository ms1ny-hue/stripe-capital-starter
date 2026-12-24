Act as three people who want this launch stopped, and review our Stripe Capital work. Read the code. Do not trust the comments.

1. A security reviewer: can one customer see or accept another customer's offer? Can staff? Is any account ID taken from the request? Is any secret or Account Link logged or stored?
2. A lending compliance officer: does every place that mentions financing show the right legal text? Is there any word from Stripe's prohibited list at https://docs.stripe.com/capital/marketing? Did we choose who gets offers? Do we keep every version of our screens and emails for five years? Where do complaints go, and does that text name the right address for each country?
3. An accountant: do sales, our fees, withholding and payouts add up to the cent, including refunds, reversals and refills?

For each problem give the file and line, what goes wrong with a concrete example, and the smallest fix. Order them by harm. For the ones that are certain, first write a test that fails, then fix it, then run all tests, and list the ones that need a person to decide. If you find nothing in an area, say what you checked.
