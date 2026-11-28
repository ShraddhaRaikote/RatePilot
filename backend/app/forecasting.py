import math
import numpy as np


def synthetic_history(seed: int = 42, current: float = 126.60, observations: int = 260):
    rng = np.random.default_rng(seed)
    daily_returns = rng.normal(0.00008, 0.0042, observations)
    rates = np.empty(observations)
    rates[0] = current / math.exp(daily_returns[1:].sum())
    for i in range(1, observations):
        rates[i] = rates[i-1] * math.exp(daily_returns[i])
    rates[-1] = current
    return rates


def monte_carlo(rates, horizon: int, target_rate=None, seed: int = 42, paths: int = 5000, target_direction="at_or_above"):
    rng = np.random.default_rng(seed)
    arr = np.asarray(rates, dtype=float)
    log_returns = np.diff(np.log(arr[arr > 0]))
    mu = float(np.mean(log_returns))
    sigma = float(np.std(log_returns, ddof=1)) if len(log_returns) > 1 else 0.004
    random_returns = rng.normal(mu, sigma, (paths, horizon))
    paths_matrix = np.empty((paths, horizon + 1))
    paths_matrix[:, 0] = arr[-1]
    for i in range(horizon):
        paths_matrix[:, i+1] = paths_matrix[:, i] * np.exp(random_returns[:, i])
    median = np.median(paths_matrix[:, 1:], axis=0)
    low = np.percentile(paths_matrix[:, 1:], 10, axis=0)
    high = np.percentile(paths_matrix[:, 1:], 90, axis=0)
    probability = None
    if target_rate is not None:
        future = paths_matrix[:, 1:]
        hits = future <= target_rate if target_direction == "at_or_below" else future >= target_rate
        probability = round(float(np.mean(hits.any(axis=1))) * 100, 2)
    return {
        "median": median.tolist(),
        "low": low.tolist(),
        "high": high.tolist(),
        "last": float(arr[-1]),
        "historical_volatility": round(sigma * math.sqrt(252), 4),
        "target_hit_probability": probability,
        "assumptions": "Monte Carlo simulation using 5,000 seeded paths, historical log-return mean and volatility, and a 252 trading-day convention.",
        "synthetic": True,
    }
