# SnapFuel

Line techs log a fueling from their phone (fuel type, tail number, meter, meter readings, FSII) and the CSR desk sees it instantly.

- **`/tech`**: phone form. Tail number and meter readings can be scanned with the camera (Claude vision reads only what's inside the blue guide boxes) or typed by hand. The last meter wheel is rounded up or down from its tick marks. Both photos are uploaded for QA.
- **`/csr`**: desktop view of fueling packages, live via Supabase Realtime, with a 30-second refresh as backup.
- **`/`**: shared PIN sign-in per role.

## Stack

Next.js (App Router) on Vercel · Supabase Postgres + Storage + Realtime · Claude API (`claude-sonnet-5-5`) for OCR.

## Setup

1. Create a Supabase project and run `supabase/migrations/0001_init.sql` (creates the `snapfuel_fuelings` table with RLS on and the private `snapfuel-photos` bucket).
2. Copy `.env.example` to `.env.local` and fill it in. Set the same variables in the Vercel project.
3. `npm install`, then `npm run dev`. Phone cameras need HTTPS, so test the camera on a Vercel preview deployment.

## Scripts

- `npm run dev`: local dev server
- `npm test`: unit tests for meter rounding and tail-number matching
- `npm run build`, `npm run lint`

## Formats

| Truck | Gallons | Totalizer |
| --- | --- | --- |
| AvGas | `0000.0` | `0000000.0` |
| Jet A | `00000` | `00000000` |
