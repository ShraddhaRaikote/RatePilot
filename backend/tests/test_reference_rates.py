from datetime import datetime, timedelta, timezone

import httpx
import pytest
from fastapi.testclient import TestClient

from app import rates
from app.main import app


@pytest.fixture
def market(monkeypatch):
    monkeypatch.setenv("FRANKFURTER_ENABLED", "true")
    cache = rates.ReferenceRates()
    monkeypatch.setattr(rates, "reference_rates", cache)
    current_date = datetime.now(timezone.utc).date()
    rows = [
        {"date": (current_date - timedelta(days=offset)).isoformat(), "base": "GBP", "quote": "INR",
         "rate": 123.0 if offset == 1 else 120.0}
        for offset in range(1, 60)
    ]

    def get(url, *, params, timeout):
        assert params["providers"] == "ecb"
        return httpx.Response(200, json=rows, request=httpx.Request("GET", url))

    monkeypatch.setattr(rates.httpx, "get", get)
    return cache, current_date


def test_published_rates_history_and_simulations_agree(market):
    _, today = market
    with TestClient(app) as client:
        latest = client.get("/api/rates/latest").json()
        assert latest["source"] == rates.SOURCE
        assert latest["rate"] == 123
        assert latest["daily_change_percent"] == 2.5
        assert latest["observation_date"] == (today - timedelta(days=1)).isoformat()
        assert latest["demo_mode"] is False
        inverse = client.get("/api/rates/latest", params={"pair": "INR/GBP"}).json()
        assert inverse["rate"] == round(1 / 123, 8)
        history = client.get("/api/rates/history", params={"days": 7}).json()
        assert len(history["observations"]) == 6
        assert history["observations"][-1]["rate"] == latest["rate"]
        forecast = client.post("/api/forecast", json={"currency_pair": "GBP/INR", "horizon": 7}).json()
        assert forecast["last"] == 123 and forecast["synthetic"] is True
        assert forecast["data_coverage"] == "59 published observations"
        quotes = client.post("/api/provider-comparison", json={
            "funding_currency": "GBP", "recipient_currency": "INR", "transfer_intent": "fixed_sender", "amount": 1000,
        }).json()
        assert quotes["quotes"][0]["exchange_rate"] == round(123 * (1 - .006), 8)
        assert quotes["quotes"][0]["simulated"] is True


def test_outage_uses_labelled_cache_or_returns_503(market, monkeypatch):
    cache, day = market
    cache.get(day)

    def fail(_):
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(rates, "fetch_reference_rates", fail)
    cache._next_fetch = 0
    with TestClient(app) as client:
        cached = client.get("/api/rates/latest")
        assert cached.status_code == 200 and cached.json()["stale"] is True
        monkeypatch.setattr(rates, "reference_rates", rates.ReferenceRates())
        assert client.get("/api/rates/latest").status_code == 503
