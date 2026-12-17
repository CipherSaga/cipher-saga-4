# cipher-saga-4
Official GitHub Repo of TechnoCrats GSV's Cipher Saga 4.0

Cipher Saga 3.0's game, ported to:

- **Frontend:** React 19, Next.js 15 (App Router), Tailwind CSS 3 + daisyUI (`frontend/`)
- **Backend:** Node.js, Express 5 (`backend/`)
- **Database + Auth:** Supabase, Postgres + Google OAuth (`supabase/schema.sql`)

## Setup

Needs Node 22+.

1. **Database.** Create a Supabase project, open the SQL Editor and run all of `supabase/schema.sql`.
2. **Google login.** Supabase Dashboard -> Authentication -> Providers -> Google: enable it with your Google OAuth client ID and secret.
   Under Authentication -> URL Configuration add `http://localhost:3000/auth/callback` to the Redirect URLs (and the production one when you deploy).
3. **Backend**
   ```sh
   cd backend
   npm install
   cp .env.example .env   # fill in the values
   npm run dev            # http://localhost:4000
   ```
4. **Frontend** (second terminal)
   ```sh
   cd frontend
   npm install
   cp .env.example .env.local   # fill in the values
   npm run dev                  # http://localhost:3000
   ```
5. **Start the game.** Sign in with an admin email, open `/admin`, enter `ADMIN_PASSWORD`, then set the game window under **Site Settings** (the default window is 10-13 March 2026) and add questions.

Admin emails are listed in `backend/src/auth.js`.

## How it fits together

The browser only talks to Next.js. `/api/*` is rewritten to Express, which holds the Supabase service role key and is the only thing that touches the database (RLS is on with no policies). Actions that must be atomic (joining a team, submitting an answer, solving a bonus) are Postgres functions in `schema.sql`.

| Cipher Saga 3.0 | Here |
| --- | --- |
| `+page.server.ts`, `api/**/+server.ts` | `backend/src/routes/*.js` |
| `hooks.server.ts` | `backend/src/auth.js` |
| Firestore transactions | functions in `supabase/schema.sql` |
| Firebase Auth | Supabase Auth, exchanged for a signed httpOnly session cookie |

## Deploying

- Backend: `npm start`, with the variables from `.env.example` plus `NODE_ENV=production` (marks cookies Secure).
- Frontend: `npm run build && npm start`. `BACKEND_URL` is read **at build time**, so set it before building.

## Sign-in

Only Google sign-in is accepted. In the Supabase dashboard, disable the **Email** provider under Authentication > Sign In / Providers, and leave every provider other than Google off.
