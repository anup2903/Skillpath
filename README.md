# Skillpath

A React code component for Framer, built for the Skillpath landing page assignment.
Fetches live course data from a flaky API and renders it as a responsive grid.

## API

Base URL: `https://syncsphere-hiv6.onrender.com`

- `GET /assignment/course-data` — returns 5–10 courses (count varies per call)
- `GET /assignment/country-code` — returns `{ "country_code": "IN" | "US" }`

Both endpoints fail intentionally on ~1/3 of requests. Failures return a
200-incompatible status (404/500) with a valid JSON body like `{"detail": "gg"}` —
so failure detection can't rely on `.json()` throwing. Every fetch here guards on
both `response.ok` and the response shape.

## Behavior

- **Courses and currency are fetched independently.** Courses render as soon as
  they load; price resolves separately and shows a brief loading state.
- **Country lookup**: retries once on failure, then falls back to a
  designer-configurable default currency. With an independent ~1/3 failure rate,
  one retry drops the fallback rate to roughly 1/9 — verified empirically by
  refreshing repeatedly (observed ~1 in 9, matching prediction).
- **Four explicit states**: loading, error, empty, success. No blank screens,
  no raw API error text shown to the user.
- **Price formatting**: `pricePaise / 100` → INR, `priceUsdCents / 100` → USD.

## Property controls

- **Fallback Currency** (IN/US) — which currency to assume if the country
  lookup fails even after retry.
- **Accent Color** — drives category labels, price text, card top-border,
  and the refundable badge.

## Extra field shown per card

`refundable` — rendered as a badge, shown only when `true`. Chosen because
refund risk is a real purchase-decision factor for a learner, unlike an
internal ID or category tag.

## Grid

`repeat(auto-fit, minmax(280px, 1fr))` — no hardcoded column counts, since
course count varies between calls.
