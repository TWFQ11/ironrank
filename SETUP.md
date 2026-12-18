# IronRank Supabase Setup

## 1. Create a Supabase project

1. Open Supabase and create a new project.
2. Save the project URL and anonymous/publishable key. Never publish a service-role key.
3. In **Project Settings → API**, copy:
   - Project URL
   - `anon` / publishable key

## 2. Run the database schema

1. Open **SQL Editor** in Supabase.
2. Open `supabase/schema.sql` from this project.
3. Run the complete SQL file.
4. Confirm these tables exist:
   - `public.profiles`
   - `public.lift_logs`

The SQL enables Row-Level Security:

- Anyone can read public profile rows for the leaderboard.
- Authenticated users can insert/update/delete only their own profile.
- Authenticated users can read/insert/update/delete only their own lift logs.

## 3. Configure authentication

In **Authentication → Providers → Email**, enable email/password sign-in.

### Google OAuth

1. Open Google Cloud Console and create or select a project.
2. Create OAuth 2.0 credentials for a Web application.
3. Copy the Google Client ID and Client Secret.
4. In Supabase, open **Authentication → Providers → Google**.
5. Enable Google and paste the Client ID and Client Secret.
6. Copy the Supabase Callback URL shown in the provider panel.
7. In Google Cloud, add that exact Supabase Callback URL as an authorized redirect URI.
8. Add these Redirect URLs in Supabase **Authentication → URL Configuration**:
   - `http://localhost:5500/`
   - `https://twfq11.github.io/ironrank/`

### Facebook OAuth

1. Open Meta for Developers and create or select an app.
2. Add Facebook Login and use the Web OAuth setup.
3. Copy the Facebook App ID and App Secret.
4. In Supabase, open **Authentication → Providers → Facebook**.
5. Enable Facebook and paste the App ID and App Secret.
6. Copy the Supabase Callback URL shown in the provider panel.
7. In Facebook Login settings, add that exact callback URL as a valid OAuth redirect URI.
8. Add these Redirect URLs in Supabase **Authentication → URL Configuration**:
   - `http://localhost:5500/`
   - `https://twfq11.github.io/ironrank/`

For local testing, add the local origin in **Authentication → URL Configuration**:

- `http://localhost:5500`
- `http://127.0.0.1:5500`

Add the final production origin when deployed.

For hosted static builds, configure redirects in the provider settings as needed.

## 4. Configure browser environment variables

This is a static frontend. Browser-safe configuration should come from `config.js`, a build-time generated file, or a hosting environment variable inserted into the build.

Create `config.js` locally:

```js
window.IRONRANK_CONFIG = {
  SUPABASE_URL: 'https://YOUR-PROJECT.supabase.co',
  SUPABASE_ANON_KEY: 'YOUR-PUBLISHABLE-OR-ANON-KEY'
};
```

Add `config.js` before `app.js` in `index.html`:

```html
<script src="config.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js"></script>
<script src="app.js"></script>
```

Alternative environment names supported by the app configuration:

```text
SUPABASE_URL
SUPABASE_ANON_KEY
```

For static hosting, use your platform's environment mechanism and inject those values into `config.js` at build/deploy time.

Do not put a Supabase service-role key, database password, or secret key in `config.js`, `app.js`, HTML, or client-side environment variables.

## 5. Protect credentials

The Supabase anon/publishable key is public by design. Database access is protected by RLS policies and authentication.

Add `config.js` to `.gitignore` if it contains a project-specific public key or is generated locally.

Example:

```text
config.js
```

## 6. Run locally

Serve the project through a local HTTP server; do not open `file://` pages for auth reliably.

```bash
python -m http.server 5500
```

Open:

```text
http://localhost:5500
```

Without a Supabase URL/key, visitors remain in Demo Mode and use browser-local profile storage.

## 7. Remove fake or seeded data

Run this only when you intentionally want to empty the leaderboard and lift history:

```sql
begin;
delete from public.lift_logs;
delete from public.profiles;
commit;
```

This does not delete Supabase authentication users. It removes only public leaderboard profiles and lift-history rows.

## 8. Test

1. Sign up with an email and password.
2. Confirm email only if Supabase email confirmation is enabled.
3. Sign in.
4. Enter lifts and save.
5. Confirm the profile and lift log appear in Supabase.
6. Open a second browser/session and confirm public leaderboard profiles are visible.
7. Confirm a signed-in user cannot update another user's profile or lift log.
