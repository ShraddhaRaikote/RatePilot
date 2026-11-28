from datetime import date, datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

class GoalInput(BaseModel):
    title: str
    category: str = "Tuition"
    funding_currency: str
    recipient_currency: str
    transfer_intent: Literal["fixed_recipient", "fixed_sender"]
    amount: float = Field(gt=0)
    budget: Optional[float] = Field(default=None, gt=0)
    baseline_rate: Optional[float] = Field(default=None, gt=0)
    target_rate: Optional[float] = Field(default=None, gt=0)
    deadline: date
    estimated_fee: float = Field(default=0, ge=0)

class RateSeries(BaseModel):
    pair: str
    observation: datetime
    rate: float

class ForecastRequest(BaseModel):
    currency_pair: str
    target_rate: Optional[float] = Field(default=None, gt=0)
    target_direction: Literal["at_or_above", "at_or_below"] = "at_or_above"
    horizon: int = Field(default=14, ge=1, le=14)
    seed: int = 42

class IntelligenceRequest(BaseModel):
    funding_currency: str
    recipient_currency: str
    transfer_intent: Literal["fixed_recipient", "fixed_sender"]
    amount: float = Field(gt=0)
    budget: Optional[float] = None
    baseline_rate: Optional[float] = None
    target_rate: Optional[float] = None
    current_rate: float = Field(gt=0)
    deadline: date
    estimated_fee: float = Field(default=0, ge=0)

class ProviderQuoteRequest(BaseModel):
    funding_currency: str
    recipient_currency: str
    transfer_intent: Literal["fixed_recipient", "fixed_sender"]
    amount: float = Field(gt=0)
    budget: Optional[float] = None
