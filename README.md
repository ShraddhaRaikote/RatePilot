# RatePilot

We don't move money. We make moving money smarter.

RatePilot is an Angular 20 + FastAPI MVP for exchange-rate intelligence and personalised international payment planning.

## Run

```powershell
cd backend
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000

cd ../frontend/ratepilot
npm install
npm start
```

Open `http://localhost:4200`. API docs are at `http://localhost:8000/docs`.

The Angular dev server proxies `/api/` to FastAPI on port 8000.

## Exchange rates and demo mode

Frankfurter v2 supplies published ECB GBP/INR reference rates and historical observations by default. RatePilot derives INR/GBP as the reciprocal. Reference rates follow the publication calendar, so weekends and holidays can show the most recent working day's observation. The backend caches the feed for 15 minutes, labels cached data during an outage, and reports it unavailable when no usable observation is cached. Frankfurter requires no API key.

Set `FRANKFURTER_ENABLED=false` for a deterministic, explicitly labelled offline demonstration. Forecasts use 5,000 seeded Monte Carlo paths based on the selected feed. Provider prices, fees and delivery times are illustrative. Rate alerts are checked when the app loads or refreshes its reference rate and pause when the feed is unavailable.

## Deploy

### Vercel Hobby

For a non-commercial demo, import the RatePilot GitHub repository into your personal Vercel Hobby account. Keep the repository root as the Root Directory and use the FastAPI preset. The project configuration builds Angular and serves it under the same origin as FastAPI. You can override the bundled public Supabase settings with `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in the project's environment variables. Add the resulting HTTPS URL, including the trailing slash, under **Authentication → URL Configuration → Redirect URLs** in Supabase.

### Docker

Build and test the same-origin production image from the repository root.

```powershell
docker build -t ratepilot .
docker run --rm -p 8080:8080 --env-file .env ratepilot
```

Copy `.env.example` to `.env` before running locally. In production, deploy the Dockerfile to a container host with outbound HTTPS access and set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in its runtime environment. The server listens on `PORT` (8080 by default), serves Angular deep links and `/api/` on the same origin, and exposes `/api/health` for container checks. Use the host's HTTPS URL in Supabase's redirect allowlist and verify email login and tracker sync against that URL before inviting users.

## Email sign-in and account trackers

1. Create or open a Supabase project. For a fresh project, apply `supabase/001_initial.sql` and then `supabase/002_account_trackers.sql`. For an existing RatePilot database with the first migration applied, apply only the second migration.
2. In Supabase **Authentication → Sign In / Providers**, enable Email and allow new users to sign up. Keep the default email link templates, or retain their `{{ .ConfirmationURL }}` links in custom templates.
3. In Supabase **Authentication → URL Configuration**, set the Site URL to the app's base address and add the exact landing URLs to **Redirect URLs**. Use `http://127.0.0.1:8080/` for the production preview, `http://127.0.0.1:4200/` for local Angular development, and the deployed HTTPS origin for public use.
4. For the Angular dev server, set `supabaseUrl` and `supabasePublishableKey` in `frontend/ratepilot/public/ratepilot-config.json`. The production container supplies those values from its runtime environment. Use the public publishable or legacy anon key.
5. Open the landing page and request a sign-in link. Open the email link in the browser that requested it. Create a tracker, then request a new link with the same email in another browser to see the same tracker.

Account trackers are stored in Supabase and protected by the existing user-specific Row Level Security policy. Demo trackers, notification inbox and display preferences stay local. Supabase's default mail delivery is limited to project team email addresses. Set up [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) in Supabase before opening sign-in to the public.

### Optional Google sign-in

Create a Web application OAuth client in Google Auth Platform and add your site's origin under **Authorized JavaScript origins**. Add the callback displayed by the Supabase Google provider under **Authorized redirect URIs** in Google. Enter the Client ID and Client Secret in Supabase **Authentication → Sign In / Providers → Google**, enable the provider, and save. The app uses the same Supabase redirect allowlist as email sign-in. [Google provider setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google)

## Security
Never place Supabase service-role keys or Twelve Data credentials in Angular code. Row Level Security policies restrict personal records to `auth.uid()`.

## Demo script
1. Open Home and show the latest GBP/INR reference rate beside My Trackers.
2. Select **New Tracker** and enter a tuition payment from India to the UK.
3. Open **View Payment Outlook** and show the payment estimate and simulated range.
4. Expand **Try a different exchange rate** and move the slider between −5% and +5%.
5. Open **Compare Transfer Providers** to compare simulated quotes for the same payment.
6. Set a rate alert or trigger a demo notification from the bell.
7. Open **Partner Demo** from the header to show the tuition estimate widget.
