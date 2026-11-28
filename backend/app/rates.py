import logging
import math
import os
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from threading import Lock
from time import monotonic

import httpx
from fastapi import HTTPException

from .forecasting import synthetic_history

PAIRS = ("GBP/INR", "INR/GBP")
SOURCE = "Frankfurter (ECB reference)"
DEMO_SOURCE = "Deterministic demo reference"
LOGGER = logging.getLogger(__name__)


@dataclass(frozen=True)
class RateSeries:
    observations: tuple[tuple[date, float], ...]
    fetched_at: datetime
    source: str
    stale: bool = False

    @property
    def demo(self):
        return self.source == DEMO_SOURCE

    def for_pair(self, pair):
        if pair == "GBP/INR":
            return self.observations
        return tuple((day, 1 / rate) for day, rate in self.observations)


def fetch_reference_rates(today):
    start = today - timedelta(days=364)
    response = httpx.get(
        "https://api.frankfurter.dev/v2/rates",
        params={"base": "GBP", "quotes": "INR", "providers": "ecb", "from": start.isoformat(), "to": today.isoformat()},
        timeout=6,
    )
    response.raise_for_status()
    observations = {}
    for row in response.json():
        day = date.fromisoformat(row["date"])
        rate = float(row["rate"])
        if row["base"] == "GBP" and row["quote"] == "INR" and start <= day <= today and math.isfinite(rate) and rate > 0:
            observations[day] = rate
    if len(observations) < 2 or today - max(observations) > timedelta(days=10):
        raise ValueError("Frankfurter returned insufficient recent reference rates")
    return RateSeries(tuple(sorted(observations.items())), datetime.now(timezone.utc), SOURCE)


class ReferenceRates:
    def __init__(self):
        self._lock = Lock()
        self._cached = None
        self._next_fetch = 0
        self._fetched_at = 0
        self._stale = False

    def get(self, today):
        with self._lock:
            now = monotonic()
            if now >= self._next_fetch:
                try:
                    self._cached = fetch_reference_rates(today)
                except (httpx.HTTPError, ValueError, TypeError, KeyError) as exc:
                    LOGGER.warning("Reference rate refresh failed: %s", exc)
                    self._stale = True
                    self._next_fetch = monotonic() + 60
                else:
                    self._stale = False
                    self._fetched_at = monotonic()
                    self._next_fetch = self._fetched_at + 900
            if self._cached and now - self._fetched_at <= 86400:
                if self._stale:
                    return RateSeries(self._cached.observations, self._cached.fetched_at, self._cached.source, stale=True)
                return self._cached
        raise HTTPException(503, "Frankfurter reference rates are temporarily unavailable.")


reference_rates = ReferenceRates()


def demo_mode():
    return os.getenv("FRANKFURTER_ENABLED", "true").lower() == "false"


@lru_cache(maxsize=1)
def demo_series(today):
    observations = tuple((today - timedelta(days=364 - index), float(rate))
                         for index, rate in enumerate(synthetic_history(observations=365)))
    return RateSeries(observations, datetime.now(timezone.utc), DEMO_SOURCE)


def market_rates():
    today = datetime.now(timezone.utc).date()
    return demo_series(today) if demo_mode() else reference_rates.get(today)
