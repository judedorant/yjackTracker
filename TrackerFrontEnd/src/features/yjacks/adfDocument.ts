import type { AdfDetails } from './types'

const amount = new Intl.NumberFormat('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const php = (cents: number) => 'PHP ' + amount.format(cents / 100)

export function adfDeductionText({ cents, payouts }: AdfDetails) {
  const payment = Math.floor(cents / payouts)
  const finalPayment = cents - payment * (payouts - 1)
  const terms = payouts === 1 ? 'The deduction will be made in one payout.'
    : finalPayment === payment ? `The deduction will be made in ${payouts} payouts of ${php(payment)} each.`
    : `The deduction will be made in ${payouts - 1} payout(s) of ${php(payment)} and a final payout of ${php(finalPayment)}.`
  return `I authorize PanAsiatic Call Centers Inc. to deduct ${php(cents)} from my salary for the Y-jack identified below. ${terms}`
}
