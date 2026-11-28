import { dateAfter, Goal, Intelligence, otherCurrency } from './ratepilot.service';

export function todayAmount(goal: Goal, plan: Intelligence) {
  return goal.funding_currency === 'INR' ? plan.cost_today : plan.recipient_today;
}

export function todayLabel(goal: Goal) {
  return goal.funding_currency === 'INR' ? 'Estimated cost today' : 'Recipient gets today';
}

export function benefitFrom(goal: Goal, current: Intelligence, scenario: Intelligence): number {
  const difference = variableAmount(goal, scenario) - variableAmount(goal, current);
  return goal.transfer_intent === 'fixed_recipient' ? -difference : difference;
}

export function variableAmount(goal: Goal, plan: Intelligence): number {
  return goal.transfer_intent === 'fixed_sender' ? plan.recipient_today : plan.cost_today;
}

export function formatVariableAmount(goal: Goal, value: number): string {
  const currency = goal.transfer_intent === 'fixed_sender' ? otherCurrency(goal.funding_currency) : goal.funding_currency;
  return currency === 'INR' ? inr(value) : new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(value);
}

export function amountLabel(goal: Goal): string {
  return goal.transfer_intent === 'fixed_recipient' ? 'Payment amount' : 'You send';
}

export function inr(value: number): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
}

export function trackerInsight(goal: Goal, rate?: number, plan?: Intelligence | null): string {
  if (goal.deadline && plan) {
    if (goal.deadline < dateAfter(0)) return 'Your planned payment date has passed.';
    if (plan.days_until_deadline === 0) return 'This payment is due today. Check delivery times.';
    if (plan.days_until_deadline <= 7) {
      const days = plan.days_until_deadline;
      return `Due in ${days} ${days === 1 ? 'day' : 'days'}. Check delivery times before you send.`;
    }
  }
  if (rate && goal.target_rate && (goal.funding_currency === 'INR' ? rate <= goal.target_rate : rate >= goal.target_rate)) {
    return 'The reference rate has reached your target.';
  }
  if (plan?.budget_status === 'Above budget') return 'Today’s estimate is above your budget.';
  if (goal.funding_currency === 'GBP' && goal.target_rate && rate) return 'A higher rate would move you closer to your target.';
  if (plan?.budget_status === 'Within budget') return 'Today’s estimate is within your budget.';
  if (goal.target_rate && rate) return 'The reference rate hasn’t reached your target yet.';
  return goal.funding_currency === 'INR' ? 'A lower rate means you pay fewer rupees.' : 'A higher rate means more rupees arrive.';
}
