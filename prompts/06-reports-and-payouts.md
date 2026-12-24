Our payout and fee reports must stay correct once customers have Stripe Capital financing. Read https://docs.stripe.com/capital/reporting-and-reconciliation first.

1. Find every place where we add up payments, fees or payouts for a connected account, and list them.
2. Withholding is a separate balance transaction of type financing_paydown (negative), with financing_paydown_reversal (positive) for reversals. Show it as its own line, so that sales, minus refunds and disputes, minus processing fees, minus our fees, minus financing, equals the amount to pay out.
3. The financing money itself (financing_payout) is not a sale. Leave it out of revenue, tax, usage figures and our payout sum.
4. A refill first pays off the old balance out of the new money. Expand the source of each financing_paydown and leave those with the reason "refill" out of the payout sum, because they did not come from sales.
5. If we trigger payouts ourselves, use the available balance from Stripe's Balance API and never pay out more than that. For bank debits, withholding can come after the funds become available, so check for a negative balance too. The report can differ from the payout for this reason: show both figures and the difference.
6. A refund to a buyer does not automatically return the withheld part. Say so in the report and in our help text for support staff.
7. Withholding is a share of the full charge on direct charges, and of the transferred amount on destination charges and separate transfers. Use the one that applies to us.

Write tests with this example from Stripe's docs: five payments of $100, a 15% payment rate and a $4 platform fee per payment. Withheld $75, our fees $20, payout $405 before processing fees. Add one test with a refund and one with a refill.
