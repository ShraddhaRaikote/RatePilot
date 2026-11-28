from fastapi.testclient import TestClient
import pytest

from app.main import app


client = TestClient(app)


@pytest.fixture(autouse=True)
def use_demo_rates(monkeypatch):
    monkeypatch.setenv("FRANKFURTER_ENABLED", "false")


def test_history_ranges_share_observations():
    short = client.get("/api/rates/history", params={"days": 7}).json()["observations"]
    long = client.get("/api/rates/history", params={"days": 365}).json()["observations"]
    assert short == long[-7:]


def test_forecast_honors_target_direction():
    request = {"currency_pair": "GBP/INR", "horizon": 7, "target_rate": 140}
    below = client.post("/api/forecast", json={**request, "target_direction": "at_or_below"}).json()
    above = client.post("/api/forecast", json={**request, "target_direction": "at_or_above"}).json()
    assert len(below["median"]) == 7
    assert below["target_hit_probability"] > 90
    assert above["target_hit_probability"] < 10


def test_provider_quotes_respect_transfer_direction_and_budget():
    response = client.post("/api/provider-comparison", json={
        "funding_currency": "INR", "recipient_currency": "GBP",
        "transfer_intent": "fixed_recipient", "amount": 1000, "budget": 100000,
    })
    assert response.status_code == 200
    quotes = response.json()["quotes"]
    assert [quote["provider"] for quote in quotes][0] == "Wise"
    assert all(quote["recipient_amount"] == 1000 for quote in quotes)
    assert all(quote["total_sender_cost"] > 126600 and not quote["within_budget"] for quote in quotes)
    assert quotes[0]["effective_exchange_rate"] == round(1000 / quotes[0]["total_sender_cost"], 8)
