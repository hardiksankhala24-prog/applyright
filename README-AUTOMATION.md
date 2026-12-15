# APPLYRIGHT Rajasthan — automated vacancy discovery

This is an automation upgrade for the APPLYRIGHT Next.js + Supabase project.

## What is automated
- On the configured Vercel Hobby schedule (daily at 09:00 UTC / 14:30 IST), a scheduled job checks the configured public official pages.
- It follows relevant recruitment/advertisement/PDF links on those pages.
- It restricts discovered links to the official domains configured in `lib/sources.ts`.
- It stores new links in Supabase `discovered_items`, with duplicate URL protection.
- The scanner logs source failures so a site redesign or outage is visible.

## What is deliberately NOT auto-published
A link containing the word "recruitment" is not necessarily a new vacancy. It may be an old notice, corrigendum, exam schedule, result or closed recruitment. Automatically publishing every detected link as an open vacancy would mislead students.
Therefore new discoveries enter an admin review queue. Once the record is verified, publish it to `opportunities` using the existing APPLYRIGHT Admin panel. This is a short review step, not manual searching/copying from scratch.

## Setup
1. Merge these files into the existing APPLYRIGHT project:
   - `lib/supabase-admin.ts`
   - `lib/sources.ts`
   - `app/api/automation/scan/route.ts`
   - `vercel.json`
2. Install dependencies: `npm install`
3. In Supabase SQL Editor, run `supabase/automation.sql`.
4. Add these server environment variables in Vercel Project Settings > Environment Variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only; NEVER prefix with NEXT_PUBLIC)
   - `CRON_SECRET` (long random value)
5. Deploy to Vercel. The included `vercel.json` schedules one daily scan at 09:00 UTC (14:30 IST), compatible with the Hobby plan daily-cron limit.
6. Test manually:
   `GET https://YOUR-DOMAIN/api/automation/scan`
   Header: `Authorization: Bearer YOUR_CRON_SECRET`
   It should return a JSON report. Do not put the secret in a browser URL.
7. Run `supabase/monitoring.sql` once in Supabase SQL Editor to create scan history. The protected dashboard is available at `/admin/monitoring`. Review new links at `/admin/discoveries`; discoveries are not auto-published.

## Add more sources
Edit `lib/sources.ts`. Use the official public page URL and exact official host. Do not add search-engine result pages, coaching sites or unofficial job blogs as trusted sources. Check each site's terms/robots rules and do not bypass login, CAPTCHA, rate limits or other access controls.

## Important limits
- This is scheduled public-page link discovery, not a guaranteed all-India/all-Rajasthan crawler.
- Official websites can change HTML, block automated requests, or publish notifications in PDFs not linked with descriptive text. Monitor logs.
- A discovered link is not a verified vacancy. Confirm post name, advertisement number, dates, eligibility, fees, corrigenda and whether applications are open against the original notice before publishing.
- Do not promise "all vacancies instantly". The scanner runs on a schedule, and some sources may not expose a machine-readable feed/API.
- To make it production-grade, build PDF text extraction, per-source parsers, change/corrigendum tracking, email/WhatsApp notification provider, retry queue, monitoring alerts, backups and a full review dashboard.

## Monitoring upgrade

The scanner stores each run and per-source result in `public.scan_runs`. This provides historical monitoring without Vercel Observability Plus. Run `supabase/monitoring.sql` once before relying on the monitoring page. The scanner counts only newly inserted URLs as new discoveries; previously seen URLs are not counted again.
