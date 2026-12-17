# IronRank Security Audit Summary

## Status

The codebase has undergone a direct security hardening pass. Remaining items requiring hosting/dashboard action are identified below.

## Findings and fixes

### High

1. **Unsanitized profile/history rendering risk**
   - Finding: Some user/database text was rendered through `innerHTML` or escaped-in-template sinks.
   - Fix: Lift history is rendered with DOM nodes and `textContent`; display names and searches are restricted or sanitized; leaderboard values continue to be escaped.

2. **Client-authoritative rank values**
   - Finding: Browser code calculates and submits score/tier values.
   - Fix: The app retains browser calculation for UX, but the schema and setup now require moving authoritative calculation to an Edge Function/server. Normal clients remain limited to `unverified` status.
   - Remaining: No trusted server ranking function exists yet in this static project.

3. **Missing secret/config protections**
   - Finding: No `.gitignore`, `.env.example`, or explicit public-key rule existed.
   - Fix: Added `.env.example`, `.gitignore`, frozen blank public config, and comments prohibiting service-role secrets.

### Medium

1. **Permissive database numeric bounds**
   - Finding: SQL allowed some unrealistic or insufficiently bounded values.
   - Fix: Added realistic bodyweight and lift bounds and display-name constraints.

2. **Local profile data still in browser storage**
   - Finding: Demo profiles persist locally and could contain stale/corrupt values.
   - Fix: Added strict profile validation and a migration path for legacy data. Passwords/tokens are not stored locally.

3. **Unknown filter values**
   - Finding: Dropdown/search values could be modified through browser devtools.
   - Fix: Lift and tier allowlists plus bounded search sanitization are used for local and live queries.

4. **Missing hosting headers**
   - Finding: Static files cannot enforce CSP or transport headers themselves.
   - Fix: Added `SECURITY.md` with CSP/header recommendations and HSTS/HTTPS guidance.

### Low

1. **Native dialog fallback**
   - Finding: Older browsers may not support `dialog.showModal()`.
   - Fix: The auth UI uses an open attribute fallback, but modal focus/escape behavior should be retested in older engines.

2. **Demo leaderboard data**
   - Finding: Demo entries are clearly synthetic but should not be presented as verified.
   - Fix: Demo copy remains explicitly demo/self-reported in UI copy.

## Manual steps

- Run `supabase/schema.sql` on the target project.
- Configure public Supabase URL and anon/publishable key.
- Never use the service-role key on the frontend.
- Add HTTP security headers through hosting.
- Verify RLS with owner/non-owner and signed-out sessions.
- Add a privileged moderator path for verification flags.
- Move ranking to an Edge Function/trusted server before production leaderboards.
