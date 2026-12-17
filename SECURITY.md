# IronRank Security and Deployment Notes

## Recommended CSP

For a static deployment with Google Fonts and the Supabase UMD client/API, use this CSP baseline and replace `https://YOUR-PROJECT.supabase.co` with the exact project origin:

```text
Content-Security-Policy:
  default-src 'self';
  base-uri 'none';
  object-src 'none';
  frame-ancestors 'none';
  frame-src 'none';
  connect-src 'self' https://YOUR-PROJECT.supabase.co wss://YOUR-PROJECT.supabase.co;
  script-src 'self' https://cdn.jsdelivr.net;
  style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' https://fonts.gstatic.com;
  img-src 'self' data:;
  media-src 'none';
  worker-src 'self';
  form-action 'self';
  upgrade-insecure-requests
```

Adjust the CSP using CSP Report-Only first if hosting injects additional scripts or styles.

## Other recommended headers

```text
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
Strict-Transport-Security: max-age=31536000; includeSubDomains
```

Only enable HSTS after HTTPS and every subdomain are ready. Configure headers in Netlify, Cloudflare Pages, Vercel, Nginx, or the hosting platform—not in application JavaScript.

## Supabase dashboard steps

1. Never place the service-role key in this project or browser config.
2. Enable email/password auth and configure password strength plus the allowed site URLs.
3. Enable email confirmation where appropriate.
4. Keep RLS enabled on `profiles` and `lift_logs`.
5. Do not expose service-role credentials to static hosting or build logs.
6. Review auth redirect URLs and remove wildcard or HTTP production origins.
7. Monitor auth and database logs for repeated sign-in attempts or anomalous writes.

## Authoritative ranking

The browser currently calculates scores for demo responsiveness. That value must not be authoritative in production. Move `ELITE`, lift weights, score calculation, tier boundaries, and percentile calculation into a Supabase Edge Function or trusted server endpoint. The database should recompute and write `ironrank_score`, `tier`, `total_kg`, and `relative_ratio`; clients should submit only validated raw measurements.

Treat all `verification_status` values from normal clients as unverified. Add a privileged/admin moderation path for `pending`, `verified`, and `rejected` transitions.

## Remaining manual checks

- Configure real public Supabase URL and anon/publishable key in `config.js` or deployment-generated config.
- Run `supabase/schema.sql` against the target project.
- Verify RLS with anon, signed-out, owner, and another-user test sessions.
- Add hosting headers and HTTPS/HSTS.
- Rotate any key that was ever exposed in a repository or public log.
