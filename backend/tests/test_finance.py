from datetime import date, timedelta
from app.models import IntelligenceRequest
from app.finance import calculate_intelligence, funding_cost, recipient_amount


def test_fixed_recipient_cost():
    assert funding_cost("fixed_recipient", 20800, 126.60, 500) == 20800*126.60+500


def test_fixed_sender_recipient_amount():
    assert recipient_amount("fixed_sender", 500, 126.60, 10) == 490*126.60


def test_budget_and_savings():
    req = IntelligenceRequest(funding_currency="GBP", recipient_currency="INR", transfer_intent="fixed_recipient", amount=20800, budget=2650000, baseline_rate=120, target_rate=125.50, current_rate=126.60, deadline=date.today()+timedelta(days=14), estimated_fee=0)
    result = calculate_intelligence(req)
    assert result["budget_status"] == "Within budget"
    assert result["cost_today"] == 2633280.0
