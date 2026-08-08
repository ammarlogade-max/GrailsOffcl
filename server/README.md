Server redirect flow
-------------------

This small server implements a fallback redirect flow so password-reset / magic links still work when Brevo/Sendinblue rewrites links for click-tracking.

How it works
- Frontend calls `POST /create-reset` with `{ email }`. Server inserts a one-time token and returns a short URL: `https://www.grailsofficial.in/r/<token>`.
- Use that short URL in transactional emails (replace the CTA `href` with the short URL). Brevo may wrap it, but the path token survives.
- When the user clicks the link, our server receives the request at `/r/:token`, looks up the associated email, and calls Supabase admin `generate_link` to create the real recovery link (with fragment). The server then redirects the browser to the real Supabase link.

Environment
- `DATABASE_URL` — Postgres connection string for storing tokens.
- `VITE_SITE_URL` — site origin (default `https://www.grailsofficial.in`).
- `VITE_SUPABASE_URL` — Supabase project URL.
- `SUPABASE_SERVICE_ROLE_KEY` — Supabase service_role key (required to call admin endpoints).

Install & run

```
cd server
npm install
node index.js
```

Notes
- This code calls the Supabase admin `generate_link` endpoint. If your Supabase deployment uses different admin endpoints, update `index.js` accordingly.
- After deploying the server, update your transactional template to use the short URL returned by `POST /create-reset` instead of the Supabase `ConfirmationURL`.
