# API and widget integration

## REST endpoints
- `GET /api/health`
- `GET /api/rates/latest?pair=GBP/INR`
- `GET /api/rates/history?pair=GBP/INR&days=90`
- `GET /api/currencies`
- `POST /api/forecast`
- `POST /api/payment-intelligence`
- `POST /api/provider-comparison`
- `GET /api/model-performance`

## Partner iframe
```html
<iframe src="https://your-ratepilot-host/partner-demo" title="RatePilot payment intelligence" width="100%" height="620" style="border:0"></iframe>
```

The partner demo is illustrative. Production embedding requires a signed partner configuration and server-side API authentication.
