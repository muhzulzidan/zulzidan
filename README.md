# Zulzidan

The Zulzidan portfolio and marketing site, built with the Next.js App Router, Contentful, Notion, and Tailwind CSS.

## Local development

1. Use the Node version declared in `.nvmrc`.
2. Copy `.env.example` to `.env.local` and provide the required credentials.
3. Install dependencies with `npm install`.
4. Start the development server with `npm run dev`.

Before accepting website audit requests, create the database table:

```bash
npm run db:migrate:audit
```

Before accepting Digital Team fit-call requests, create its table:

```bash
npm run db:migrate:inquiries
```

## Environment variables

- `DATABASE_URL` and the related `PG*`, `POSTGRES_*`, and `DB_*` variables configure Neon/Postgres access.
- `CONTENTFUL_SPACE_ID` and `CONTENTFUL_ACCESS_TOKEN` provide blog and portfolio content.
- `CONTENTFUL_ENVIRONMENT` defaults to `master`.
- `NOTION_API_TOKEN` and `NOTION_DATABASE_ID` provide the links page.
- `MAILCHIMP_ENDPOINT` enables newsletter subscriptions.
- `NEXT_PUBLIC_GA_ID` and `NEXT_PUBLIC_META_PIXEL_ID` configure analytics.
- `NEXT_PUBLIC_BOOKING_URL` optionally sends qualified leads directly to your public scheduling page after intake. When omitted, the confirmation promises a booking link by email.
- `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `ADMIN_SESSION_SECRET` protect the audit admin page with a signed, HTTP-only session cookie.

The free website audit form submits to the local `/api/audit` Next.js route,
which stores requests in the configured Postgres database.

The administrator can sign in at `/admin/login/` and view project enquiries at `/admin/inquiries/` or website audits at `/admin/audits/`.

## Free website waitlist

The homepage showcases selected client work and an interactive demo. `/free-website/` accepts requests for the free one-page website program. Set the server-only `LEADS_DATABASE_URL` to the shared Zulzidan Leads Postgres database and run `npm run db:migrate:waitlist`. New applicants appear as pro bono collaborations in the tracker; existing contacts are linked without overwriting their records. Review applications, record referral outcomes, and export CSV at `/admin/waitlist/` with the existing admin login.

Without the waitlist environment settings at build time, visitors can apply through a prefilled email link. Those email applications need manual entry in the tracker. Configure the settings and redeploy to enable automatic capture. See [funnel setup, measurement, and verification](docs/waitlist-funnel.md). No confirmation email or outreach is sent automatically.

Variables without the `NEXT_PUBLIC_` prefix are server-only. Never commit `.env.local` or expose server credentials to client-side code.

## Marketing campaign workspaces

- [Starter Sprint Meta campaign](./marketing/starter-sprint-meta/README.md) — strategy, creative production, launch readiness, measurement, and performance trackers for Instagram and Facebook.

## Monthly digital support checkout

Run `npm run db:migrate:website-support`. Invoice requests and payment confirmation
appear at `/admin/website-support/`. Follow up with invoice requesters from the
admin queue. These invoices are handled manually.

For self-serve checkout, create three active PayPal plans with one indefinite
monthly USD billing cycle and a first charge of $249, $950, or $1,950 respectively.
Configure the matching plan IDs, app credentials, and webhook ID. Subscribe to
`PAYMENT.SALE.COMPLETED` at `/api/website-support/paypal-webhook/`. Use sandbox
credentials with `PAYPAL_MODE=sandbox` and set `WEBSITE_SUPPORT_RETURN_ORIGIN` to
the accessible test origin. Use `PAYPAL_MODE=live` only after an approval and
payment webhook pass in sandbox. The return origin defaults to zulzidan.com.

Set `META_DATASET_ID`, `META_CAPI_ACCESS_TOKEN`, and `META_GRAPH_API_VERSION` to
enable opt-in measurement. For a sandbox test, set `META_TEST_EVENT_CODE` from
Events Manager. Leave it empty in production. Use `utm_campaign`, `utm_content`,
`utm_source`, and `ad_id={{ad.id}}` in ad URL parameters. Purchase is sent once
per subscription, from the first confirmed payment. Renewals can be reviewed
in PayPal.
