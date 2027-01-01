# Setup — connecting Galaxy Check-In to Supabase

## Local development (Supabase in Docker) — the default for `yarn dev`

Day-to-day development runs against a local Supabase stack in Docker, not the hosted
project. Needs Docker Desktop running; the CLI comes with `yarn install` (devDependency).

```bash
yarn install
yarn db:start      # pulls + starts the stack, applies every migration, runs the seeds
yarn db:status     # prints the local URL and the anon key
```

Put the local URL + anon key in **`.env.development.local`** (gitignored). Vite loads it
for `yarn dev` ahead of `.env`, so dev hits Docker while `yarn build` keeps using `.env`:

```bash
VITE_SUPABASE_URL=http://127.0.0.1:55321
VITE_SUPABASE_ANON_KEY=<anon key from yarn db:status>
```

Then `yarn dev` and sign in with a seeded account (`supabase/seed.local-users.sql`):
`admin@galaxy.local` or `staff@galaxy.local`, password `galaxy-local`.

| What | Where |
| --- | --- |
| API | http://127.0.0.1:55321 |
| Studio (DB browser) | http://127.0.0.1:55323 |
| Postgres | `postgresql://postgres:postgres@127.0.0.1:55322/postgres` |
| Mailpit (auth emails) | http://127.0.0.1:55324 |

Ports are 553xx (not the CLI's 543xx default) so this stack can run alongside another
local Supabase project. Config lives in `supabase/config.jsonc`.

- `yarn db:reset` — wipe the local DB and re-apply all migrations + seeds (local only).
- `yarn db:stop` — stop the containers (data is kept in a Docker volume).
- `yarn db:seed:report` — load a year of sample activity for the admin **Report**
  (`supabase/seed.local-report.sql`: 180 "Sample …" customers with phones `0499 000 001`–`180`,
  three "Sample" branches, ~2,000 check-ins up to now). Re-run it any time for fresh dates;
  each run replaces the previous one. `yarn db:reset` loads it too.
- `yarn db:seed:report:clear` — remove that sample data again.
- `yarn dev:remote` — run the dev server against the hosted project in `.env` instead.

### Changing the schema

`supabase/schemas/` is the readable copy of the database: one file per table, function and
type, showing its current definition (so you don't have to read 20 migrations to see what
`create_checkin` looks like today). It is never applied to a database — migrations still do
all the work.

1. Edit the files in `supabase/schemas/` (or add one for a new table / function).
2. `yarn db:migration <name>` writes a migration containing just the difference.
3. Review it. Generated SQL is plain `CREATE` / `ALTER`; if a statement could fail halfway on
   the hosted database, add the guards the older migrations use (`if not exists`,
   `drop … if exists` first).
4. `yarn supabase migration up` applies it locally (keeps your data; `yarn db:reset` starts
   clean), then `yarn db:types` and commit the schema files, the migration and the types.

Data changes (inserts, updates, backfills) are not generated: write those by hand in a new
file under `supabase/migrations/`. Writing a schema migration by hand still works too, as long
as `supabase/schemas/` is updated to match — CI checks the two agree.

You don't apply migrations to the hosted project yourself: **merging to `main` does it**.

### CI and hosted migrations (`.github/workflows/ci.yml`)

- Every pull request: typecheck, lint and build, plus a fresh Postgres with every migration
  applied from scratch, a check that `src/types/database.types.ts` is up to date, and a
  check that `supabase/schemas/` matches the migrations.
- A push to `main` (or Actions → CI → **Run workflow** on `main`) then links the hosted project
  and runs `supabase db push --remote --yes`: a dry run listing what will be applied, the push, then
  the migration list. The hosted database is never reset or seeded.
- One-time setup on GitHub: repository secrets `SUPABASE_ACCESS_TOKEN` (a personal access
  token from https://supabase.com/dashboard/account/tokens), `SUPABASE_PROJECT_ID` (the project
  ref) and `SUPABASE_DB_PASSWORD`, and an environment named `production` (add a required
  reviewer there if you want to approve each deploy).
- Before the first run, check the hosted history matches the files:
  `yarn supabase link --project-ref <ref>` then `yarn supabase migration list --remote`. Every
  migration already on the hosted database must show as applied, otherwise the push would run
  it again.

## Hosted project

The steps below set up the hosted Supabase project. Follow them once.

## 1. Create a Supabase project

1. Go to https://supabase.com → create a new project.
2. In **Project Settings → API**, copy:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon public** key → `VITE_SUPABASE_ANON_KEY`

## 2. Local env + install

This project uses **yarn**.

```bash
yarn install
cp .env.example .env
# then paste the two values into .env
```

The anon key is safe in the browser — Row Level Security enforces access.

## 3. Apply the schema

Run the migrations against your project, in order. Either paste each file into the
Supabase **SQL Editor** and run it, or use the CLI (`supabase db push`):

1. `supabase/migrations/0001_init.sql` — tables + base RLS
2. `supabase/migrations/0002_admin_auth_rpcs.sql` — profiles/admin, kiosk RPCs,
   notifications, tightened policies
3. `supabase/seed.sql` — services, technicians, loyalty program, sample customers

## 4. Create an admin user

1. **Authentication → Users → Add user** (email + password). Confirm the user.
2. The `on_auth_user_created` trigger creates a `profile` row automatically. Make it an
   admin — in the SQL Editor:

   ```sql
   update public.profile set is_admin = true
   where email = 'you@example.com';
   ```

3. Sign in at `/admin/login`.

## 5. (Optional) Notifications Edge Function

SMS/email are **stubbed** — the app records notification intent via the
`queue_notification` RPC (rows in `notification` with status `stubbed`). No message is
sent yet, and the app does not call the Edge Function today.

Two Supabase **Edge Functions** (Deno) send SMS via **ClickSend** (shared logic in
`supabase/functions/_shared/sms.ts`). Supabase hosts them; there's no server to run.

- `send-notification` — sends one SMS: check-in confirmations (built-in `template`) and
  marketing campaigns (fully-rendered `message`). Records a `notification` row.
- `send-birthday-sms` — texts today's birthdays (consented, once per year). Invoked daily
  by the `daily-birthday-sms` pg_cron job.

```bash
supabase functions deploy send-notification
supabase functions deploy send-birthday-sms
# ClickSend creds (once); without them, sends degrade to logged 'stubbed' rows:
supabase secrets set CLICKSEND_USERNAME=... CLICKSEND_API_KEY=... CLICKSEND_FROM=GalaxyNail
```

`SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are injected automatically by the Edge
runtime.

**Enable the daily birthday cron** (migration `0004` sets up the job, but it needs the
function URL + a service-role key to call itself). Run once in the SQL editor:

```sql
insert into app_secret (key, value) values
  ('edge_url', 'https://<project-ref>.functions.supabase.co'),
  ('service_role_key', '<your-service-role-key>')
on conflict (key) do update set value = excluded.value;
```

`app_secret` has no RLS policies, so only the service role / SECURITY DEFINER job reads it
— the keys never reach the browser. The job runs at 09:00 UTC; adjust the schedule in the
`cron.schedule('daily-birthday-sms', ...)` call if you want salon-local time.

> The IDE may flag `Deno`/`https://` imports in `index.ts` as errors — that's because the
> editor type-checks it as Node. It's a Deno file; it runs fine on deploy. Install the Deno
> VS Code extension for this folder to silence the warnings (optional).

## 6. Run

```bash
yarn dev
```

- Kiosk: `/`
- Admin: `/admin` (redirects to `/admin/login` until you sign in as an admin)
