# APPLYRIGHT Rajasthan — Full Starter + Vacancy Discovery Automation

## Start here
1. Install Node.js LTS.
2. Run `npm install`.
3. Create Supabase project; run `supabase/schema.sql`, then `supabase/automation.sql`.
4. Copy `.env.example` to `.env.local` and fill values.
5. Create an account at `/login`, then promote your own user UUID to admin using the SQL comment in `supabase/schema.sql`.
6. Run `npm run dev` and open `http://localhost:3000`.

## Deploy + automate
- Push project to a private GitHub repository.
- Import it into Vercel or another Node.js host.
- Add environment variables from `.env.example` in the host settings.
- Add a scheduled job every 15 minutes using your host's cron feature or cron-job.org. Request:
  `GET https://YOUR-DOMAIN/api/automation/scan`
  Header: `Authorization: Bearer YOUR_CRON_SECRET`
- `vercel.json` is included as an optional Vercel Cron configuration; schedule availability depends on the plan.

## Vacancy workflow
1. Scanner checks the configured official public pages in `lib/sources.ts`.
2. New recruitment-related links are saved in Supabase `discovered_items`.
3. Admin opens `/admin/discoveries`, checks the original official notice and marks the link reviewed.
4. Admin enters the verified vacancy details in `/admin` and publishes it.
5. Published opportunities appear on the public homepage with source and apply links.

## Critical truth
There is no universal public API/feed that guarantees automatic access to every Rajasthan vacancy, scholarship, admit card, answer key and result. Official sites change layouts and may not expose feeds. This system automatically discovers links on the configured pages; it does not bypass logins/CAPTCHAs or claim every notice is captured. Human verification before publishing protects applicants from wrong dates, old notices, corrigenda and false matches.

The existing AI explainer endpoint is included, but set `GEMINI_API_KEY` server-side and add an interface before offering it to users. Email/SMS/WhatsApp alerts require a messaging provider and consent. Add privacy policy, terms, contact/support, monitoring, backups, rate limiting and security review before public launch.
