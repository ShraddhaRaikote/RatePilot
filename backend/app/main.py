import os
from datetime import datetime, timedelta, timezone
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .models import ForecastRequest, IntelligenceRequest, ProviderQuoteRequest
from .forecasting import monte_carlo
from .finance import calculate_intelligence
from .rates import PAIRS, demo_mode, market_rates

app = FastAPI(title="RatePilot API", version="0.1.0")
origins = [x.strip() for x in os.getenv("FRONTEND_ORIGINS", "http://localhost:4200").split(",")]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

@app.get("/api/health")
def health():
    return {"status": "ok", "demo_mode": demo_mode(), "timestamp": datetime.now(timezone.utc).isoformat()}

@app.get("/api/rates/latest")
def latest(pair: str = "GBP/INR"):
    if pair not in PAIRS:
        raise HTTPException(400, "Unsupported currency pair")
    series = market_rates()
    (_, previous), (observed, rate) = series.for_pair(pair)[-2:]
    return {"pair": pair, "rate": round(rate, 8), "inverse_rate": round(1 / rate, 8),
            "previous_close": round(previous, 8), "daily_change_percent": round((rate / previous - 1) * 100, 4),
            "source": series.source, "observation_date": observed.isoformat(), "fetched_at": series.fetched_at.isoformat(),
            "demo_mode": series.demo, "stale": series.stale}

@app.get("/api/rates/history")
def history(pair: str = "GBP/INR", days: int = 90):
    if pair not in PAIRS:
        raise HTTPException(400, "Unsupported currency pair")
    if days < 7 or days > 365:
        raise HTTPException(400, "days must be between 7 and 365")
    series = market_rates()
    start = datetime.now(timezone.utc).date() - timedelta(days=days - 1)
    return {"pair": pair, "source": series.source, "stale": series.stale, "demo_mode": series.demo, "observations": [
        {"date": day.isoformat(), "rate": round(rate, 8)}
        for day, rate in series.for_pair(pair) if day >= start
    ]}

@app.get("/api/currencies")
def currencies():
    return {"pairs": list(PAIRS), "demo_mode": demo_mode()}

@app.post("/api/forecast")
def forecast(req: ForecastRequest):
    if req.currency_pair not in PAIRS:
        raise HTTPException(400, "Unsupported currency pair")
    series = market_rates()
    observations = series.for_pair(req.currency_pair)
    rates = [rate for _, rate in observations]
    if len(rates) < 30:
        raise HTTPException(503, "Not enough published observations to calculate an outlook.")
    result = monte_carlo(rates, req.horizon, req.target_rate, req.seed, 5000, req.target_direction)
    return {"currency_pair": req.currency_pair, "horizon": req.horizon,
            "generated_at": datetime.now(timezone.utc).isoformat(), "source": series.source,
            "observation_date": observations[-1][0].isoformat(), "demo_mode": series.demo,
            "data_coverage": f"{len(rates)} {'synthetic' if series.demo else 'published'} observations", **result}

@app.post("/api/payment-intelligence")
def intelligence(req: IntelligenceRequest):
    return calculate_intelligence(req)

@app.post("/api/provider-comparison")
def provider_comparison(req: ProviderQuoteRequest):
    pair = (req.funding_currency, req.recipient_currency)
    if pair not in {("GBP", "INR"), ("INR", "GBP")}:
        raise HTTPException(400, "Demo quotes support GBP and INR transfers")
    fee = {"Wise": 0.006, "Remitly": 0.009, "Revolut": 0.007, "Flywire": 0.012}
    out = []
    series = market_rates()
    observed, base = series.for_pair("/".join(pair))[-1]
    timestamp = datetime.now(timezone.utc).isoformat()
    for i, (name, markup) in enumerate(fee.items()):
        effective = base * (1-markup)
        if req.transfer_intent == "fixed_recipient":
            recipient = req.amount
            converted_cost = recipient / effective
            transfer_fee = round(converted_cost * (0.004 + i*0.001), 2)
            total_sender_cost = round(converted_cost + transfer_fee, 2)
        else:
            transfer_fee = round(req.amount * (0.004 + i*0.001), 2)
            recipient = round((req.amount-transfer_fee)*effective, 2)
            total_sender_cost = req.amount
        out.append({
            "provider": name,
            "exchange_rate": round(effective, 8),
            "transfer_fee": transfer_fee,
            "exchange_rate_markup_percent": round(markup * 100, 2),
            "total_sender_cost": total_sender_cost,
            "recipient_amount": recipient,
            "effective_exchange_rate": round(recipient / total_sender_cost, 8) if total_sender_cost else 0,
            "delivery_time": "1–2 business days",
            "quote_timestamp": timestamp,
            "quote_freshness": "Simulated",
            "simulated": True,
            "within_budget": req.budget is not None and total_sender_cost <= req.budget,
        })
    out.sort(key=lambda x: x["total_sender_cost"] if req.transfer_intent == "fixed_recipient" else -x["recipient_amount"])
    return {"demo_mode": True, "quotes": out, "source": series.source, "observation_date": observed.isoformat(),
            "reference_demo_mode": series.demo, "stale": series.stale,
            "disclaimer": "Illustrative fees, delivery times and markups. Confirm actual prices and delivery with the provider."}

@app.get("/api/model-performance")
def model_performance():
    return {"status": "not_backtested", "demo_mode": demo_mode(),
            "message": "Walk-forward evaluation has not been run. The forecast has no measured accuracy score.",
            "evaluated_observations": 0}
