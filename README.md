# Ehab Job Hub

A personal job-search dashboard, built as a static site for GitHub Pages.
No backend, no database, no paid service, no build step. Open it and it works.

Live site: https://ehabmuse9.github.io/ehab-job-hub/

## What it does

- **Dashboard** — how many jobs are available, how many are verified, strong matches, what is waiting for your approval, applications sent, interviews, the best opportunities, and when the data was last updated.
- **Jobs** — every published listing as a card (title, company, remote type, eligible countries, employment type, salary, posted date, last verification date, match score, verification status, application stage), with a full detail view: original description, application link, company site, source link, requirements, matching skills, missing skills, reasons it fits, risk flags and the evidence used to verify it. Ten filters on top.
- **Preferences** — fully editable: target job titles, category priority, keywords, excluded industries, target countries, salary floor, employment types, working arrangement, weekly hours, required skills, your skills, excluded companies and excluded job types. Import/export as JSON, copy as text to send to Instinct, restore defaults.
- **Application tracker** — ten stages from New to Closed, with private notes and a history of every stage change. JSON backup and restore.
- **CV & Documents** — references to CVs and documents kept in your private Drive: company, job title, creation date, status and the private link.
- **Search history** — what each search run found: opportunities, verified, rejected, strong matches, new companies and errors.
- Light and dark theme, responsive from a 390px phone up to a desktop.

## Project structure

```
index.html                       app shell (nav, header, footer)
assets/css/app.css               all styles, light + dark theme
assets/js/app.js                 theme, routing, data loading
assets/js/data.js                loads data/jobs.json and data/search-history.json
assets/js/store.js               preferences, tracker, documents, backup (localStorage)
assets/js/views.js               one render function per section
data/jobs.json                   the job dataset (published by Instinct)
data/search-history.json         one record per search run (published by Instinct)
data/default-preferences.json    starter preferences used on first visit
```

## How the data works

The site never searches for jobs and never invents one. It reads `data/jobs.json`
and shows exactly what is in it. If the file is empty, the dashboard says so.

`data/jobs.json`:

```json
{
  "schema_version": 1,
  "generated_at": "2026-12-06T14:00:00Z",
  "generated_by": "Instinct",
  "jobs": [
    {
      "id": "job-2026-12-06-001",
      "company": "Example Ltd",
      "title": "Business Analyst",
      "category": "Business Analysis",
      "location": "Remote (EMEA)",
      "remote_type": "remote",
      "eligible_countries": ["Egypt", "United Arab Emirates"],
      "employment_type": "full-time",
      "weekly_hours": 40,
      "salary": 25000,
      "currency": "EGP",
      "salary_period": "month",
      "seniority": "mid",
      "description": "Original posting text.",
      "requirements": ["SQL", "Excel", "Requirements gathering"],
      "source_url": "https://example.com/job/123",
      "official_company_url": "https://example.com/careers",
      "application_url": "https://example.com/job/123/apply",
      "posted_date": "2026-12-01",
      "deadline": "2026-12-31",
      "last_verified": "2026-12-06",
      "verification_status": "verified",
      "verification_evidence": "Live on the company careers page on 6 Dec 2026; company domain registered 2014.",
      "match_score": 82,
      "match_reasons": ["Excel and SQL are core to the role"],
      "matching_skills": ["Excel", "SQL"],
      "skill_gaps": ["Power BI"],
      "risk_flags": [],
      "added_at": "2026-12-06T14:00:00Z"
    }
  ]
}
```

Only `title` and `company` are required; a record missing either is skipped and the
dashboard shows a warning listing what was skipped. `verification_status` is
`verified`, `unverified` or `suspicious`. `match_score` is 0–100.

`data/search-history.json`:

```json
{
  "schema_version": 1,
  "runs": [
    {
      "id": "run-2026-12-06",
      "date": "2026-12-06",
      "opportunities_found": 14,
      "verified": 6,
      "rejected": 3,
      "strong_matches": 2,
      "new_companies": ["Example Ltd"],
      "errors": ["LinkedIn blocked automated access"]
    }
  ]
}
```

## How to update job data

1. Edit `data/jobs.json` on GitHub (or let Instinct commit it).
2. Commit to `main`.
3. GitHub Pages redeploys in about a minute. Reload the site. The browser fetches
   `data/jobs.json` with `cache: no-store`, so a normal reload shows the new data.

Keep the file valid JSON. If it breaks, the dashboard shows an error banner with
the exact reason and a "Try again" button instead of pretending everything is fine.

## How to change preferences

Use the Preferences page and press **Save preferences**. They are stored in the
browser's `localStorage` under `ejh.prefs.v1`, so they are private to the browser
you use. To move them:

- **Export JSON** / **Import JSON** — a `job-preferences.json` file.
- **Copy as text** — a plain-text summary you can paste into a chat with Instinct.

Defaults live in `data/default-preferences.json`; editing that file changes what a
fresh browser starts with. **Restore defaults** clears your saved copy.

## What stays private

`localStorage` in your browser holds your preferences, application tracker, notes
and document references. None of that is committed to the repository. The public
files contain no CVs, phone numbers, addresses, identity documents, application
answers, API keys or tokens.

This site has no login. Anyone with the link can open it and see `data/jobs.json`,
so treat everything in that file as public.

## Deploy

GitHub Pages, branch `main`, folder `/` (root). Nothing else is needed: there is no
build step and no Jekyll dependency (no files start with an underscore). Any change
pushed to `main` redeploys automatically.

To run it locally, serve the folder over HTTP rather than opening the file directly
(the browser blocks `fetch` on `file://`):

```
python3 -m http.server 8000
```

then open http://localhost:8000/.

## Limitations

- No backend and no authentication: the site cannot search, apply or store anything
  server-side. Job searching is Instinct's job; the site is the window into it.
- `localStorage` is per browser and per device. Clearing site data clears your
  tracker and preferences, so export a backup first.
- Salary filters compare the number as listed; mixed currencies are not converted.
- Match scores come from the data file. The site does not recompute them.
