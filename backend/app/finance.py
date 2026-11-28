import math
from datetime import date


def converted_amount(intent: str, amount: float, rate: float, fee: float = 0.0) -> float:
    if intent == "fixed_recipient":
        return amount * rate + fee
    return amount - fee if False else amount * (1 if intent == "fixed_sender" else 1)


def recipient_amount(intent: str, amount: float, rate: float, fee: float = 0.0) -> float:
    if intent == "fixed_sender":
        return (amount - fee) * rate
    return amount


def funding_cost(intent: str, amount: float, rate: float, fee: float = 0.0) -> float:
    if intent == "fixed_recipient":
        return amount * rate + fee
    return amount + fee


def target_savings(intent: str, amount: float, current_rate: float, target_rate: float, fee: float = 0.0) -> float:
    current_cost = funding_cost(intent, amount, current_rate, fee)
    target_cost = funding_cost(intent, amount, target_rate, fee)
    return current_cost - target_cost


def days_until(deadline: date) -> int:
    return max(0, (deadline - date.today()).days)


def calculate_intelligence(req):
    cost_today = funding_cost(req.transfer_intent, req.amount, req.current_rate, req.estimated_fee)
    recipient_today = recipient_amount(req.transfer_intent, req.amount, req.current_rate, req.estimated_fee)
    baseline_cost = None
    baseline_diff = None
    if req.baseline_rate:
        baseline_cost = funding_cost(req.transfer_intent, req.amount, req.baseline_rate, req.estimated_fee)
        baseline_diff = cost_today - baseline_cost
    target_savings_value = None
    if req.target_rate:
        target_savings_value = target_savings(req.transfer_intent, req.amount, req.current_rate, req.target_rate, req.estimated_fee)
    budget_remaining = None
    budget_status = "No budget set"
    if req.budget:
        budget_remaining = req.budget - cost_today
        budget_status = "Within budget" if budget_remaining >= 0 else "Above budget"
    if req.transfer_intent == "fixed_recipient":
        maximum_affordable = (req.budget - req.estimated_fee) / req.amount if req.budget else None
    else:
        maximum_affordable = req.budget / req.amount if req.budget else None
    return {
        "cost_today": round(cost_today, 2),
        "recipient_today": round(recipient_today, 2),
        "baseline_cost": round(baseline_cost, 2) if baseline_cost else None,
        "baseline_difference": round(baseline_diff, 2) if baseline_diff is not None else None,
        "target_savings": round(target_savings_value, 2) if target_savings_value is not None else None,
        "budget_remaining": round(budget_remaining, 2) if budget_remaining is not None else None,
        "budget_status": budget_status,
        "maximum_affordable_rate": round(maximum_affordable, 6) if maximum_affordable else None,
        "days_until_deadline": days_until(req.deadline),
    }
