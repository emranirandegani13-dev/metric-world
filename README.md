# METRIC | متریک — World City Comparison

A bilingual (Persian/English) city comparison web app with map, distance, estimated flight time, road route (when available), time-zone difference, current weather, country/language/literacy information, first-party opt-in analytics, private feedback, and a password-protected admin dashboard.

## Important: this is a deployable source package, not a hosted website
You still need a domain, a Node.js host with persistent disk, environment variables, and to complete Google Search Console / ad network registration. No real hosting, Google account, AdSense account, or API key was connected from this workspace.

## Run locally
1. Install Node.js 20+.
2. Copy `.env.example` to `.env` and set unique credentials and a random `JWT_SECRET` (32+ characters).
3. Run `npm install` then `npm start`.
4. Open `http://localhost:3000` and admin at `http://localhost:3000/admin`.
5. The SQLite database is created as `metric.sqlite`. Use a persistent disk in production and back it up.

## Production deployment
Deploy as a Node.js web service on a host that supports Node 20+ and persistent storage (a VPS, Render persistent disk, Railway volume, Fly volume, etc.). Set the start command to `npm start`, mount persistent storage, and set `DB_PATH` to the mounted disk path. Configure HTTPS and your domain. Do not deploy the SQLite database on ephemeral storage.

Set these environment variables:
- `SITE_URL`: your real canonical HTTPS domain.
- `ADMIN_USERNAME`, `ADMIN_PASSWORD`: unique strong administrator credentials.
- `JWT_SECRET`: random secret, never commit it.
- `OPENAI_API_KEY`: optional, server-side only; enables admin-triggered AI notes.
- `OPENAI_MODEL`: an available model in your OpenAI API account (default is `gpt-6-luna` in this template; change if your account uses another model).

Never put `OPENAI_API_KEY`, admin password, or `JWT_SECRET` in HTML or client-side JavaScript.

## Domain / SEO setup before Google
Replace `https://YOUR-DOMAIN.com` in:
- `public/index.html` canonical URL and JSON-LD
- `public/robots.txt`
- `public/sitemap.xml`

Then:
1. Add and verify your domain in Google Search Console.
2. Submit `https://YOUR-DOMAIN.com/sitemap.xml`.
3. Ensure HTTPS, mobile usability, and page performance.
4. Publish original useful content (FAQ, methodology, data-source notes); avoid thin or automatically generated doorway pages.
5. Search indexing and ranking are not guaranteed. A site cannot force itself to appear first for “compare cities”.

## Ad integration
The home page includes an ad placeholder. After your ad network approves the site, replace the placeholder with the network's official ad snippet and slot ID. Keep ads clearly distinguishable from navigation/content. Ad approval and revenue are not guaranteed. Add the network's required consent management for regions where it is required; the included privacy page is a starter and must be reviewed/updated for your actual provider and jurisdiction.

## Analytics and admin
- Analytics is opt-in. If the visitor accepts, a random browser identifier and page-view/compare events are sent to `/api/event`.
- Admin dashboard: `/admin`; login is protected with environment credentials and an 8-hour signed token.
- Dashboard shows event counts, unique browser IDs, daily counts, popular city pairs, and private feedback. These are first-party site counts, not Google Analytics and not verified unique human users (clearing browser storage or switching devices changes IDs).
- Feedback is stored in SQLite and visible only in the authenticated admin endpoint/dashboard.

## Automatic data refresh and AI
- Server fetches World Bank adult-literacy indicator data at startup and daily at 03:17 UTC; data is cached with source attribution.
- Admin button can call OpenAI Responses API to create a short explanatory note based only on cached source data. AI does not invent or independently verify facts and does not replace the original data source.
- AI is optional and may incur API charges. It is not continuously running; scheduled source refresh is automatic, AI note refresh is manually triggered in admin in this starter.
- Weather/time/route/geocoding on the client use the public providers already referenced by the map. Their uptime, rate limits and coverage are outside this project's control.

## Before launch checklist
- Replace domain placeholders.
- Set strong secrets; do not use `.env.example` values.
- Configure persistent storage and backups.
- Test admin login, feedback, analytics consent and database persistence.
- Add contact details and revise Privacy/Terms pages.
- Review data provider attribution and usage policies.
- Apply a suitable consent management platform before enabling personalized ads.
- Check the site with Google Search Console, PageSpeed Insights and your ad provider's policy checker.
