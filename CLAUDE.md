# Galaxy Check-In

A web-based customer check-in app for nail salons, similar to **GoCheckIn** (by
Fastboy). Customers check in at a front-desk tablet (kiosk mode) by entering their
phone number, pick services and a preferred technician, and join the waitlist. Staff
manage the queue and customers earn loyalty points and receive SMS notifications.

**Reference product**: GoCheckIn by Fastboy — the kiosk flow below mirrors it.
Walkthrough video: https://www.youtube.com/watch?v=izKcadhd-9s

## Tech Stack

- **Frontend**: React + TypeScript, built with Vite
- **Styling**: Tailwind CSS (kiosk-first: large touch targets, high contrast)
- **Backend / DB / Auth**: Supabase (Postgres, Auth, Realtime, Row Level Security)
- **SMS**: Twilio (via a Supabase Edge Function — never call Twilio from the browser)
- **State/Data**: TanStack Query for server state; Supabase Realtime for the live queue
- **Routing**: React Router

## Project Structure

```
src/
  routes/          # Page-level components (kiosk check-in flow, staff dashboard)
    kiosk/         # Customer-facing flow: phone entry -> services -> tech -> confirm
    staff/         # Staff-facing: login, live queue, customer/loyalty management
  components/      # Reusable UI (shared across routes)
  lib/
    supabase.ts    # Supabase client singleton
    queries/       # TanStack Query hooks wrapping Supabase calls
  types/           # Shared TypeScript types (mirror the DB schema)
supabase/
  migrations/      # SQL schema migrations (source of truth for the DB)
  schemas/         # Readable copy of the current schema, one file per object
  functions/       # Edge Functions (e.g. send-sms)
```

## Core Domain Model

- **customer** — identified by phone number (primary lookup key). Has name, visit
  count, `points_balance` (current redeemable loyalty points).
- **service** — offerings grouped by category (e.g. category "Manicure Fastboy" →
  service "Regular Manicure"). Has name, category, price, duration.
- **technician** — staff who perform services; has name, active flag, optional photo
  (kiosk shows an avatar with the initial when no photo).
- **checkin** — one visit. Links a customer to selected services and (optionally) a
  requested technician. Has a status: `waiting` → `in_service` → `completed` (or
  `cancelled`). This drives the queue.
- **loyalty_program** — the salon's earn/redeem rule (e.g. "10 points get $10 off").
  Single active config; shown on the phone-entry screen.
- **loyalty_transaction** — points earned/redeemed per checkin (signed amount + reason).

### Loyalty rules

- The **program info card** ("10 Point — 10 points get $10 off") is always visible on
  the phone-entry screen, next to the keypad.
- After a known customer enters their phone, if their `points_balance` meets the
  redemption threshold, **remind them they can redeem** (e.g. a banner: "You have 20
  points — redeem for $20 off!"). New/unknown numbers just see the generic program card.
- Points are awarded when a checkin is marked `completed`, written as a
  `loyalty_transaction` and reflected in `points_balance`.

## Key Flows

### Kiosk check-in flow (mirrors GoCheckIn)

Each step is its own route/screen. Dark theme, large touch targets, big NEXT button.

1. **Phone entry** — heading "PLEASE ENTER YOUR PHONE NUMBER", on-screen numeric
   keypad (1–9, 0, `delete`), the entered number shown formatted `(832) 968-66…`.
   - Left of the keypad: the **loyalty program info card** ("10 Point — 10 points get
     $10 off"), always visible.
   - Bottom: consent checkbox + Terms/Privacy text ("By checking this box and clicking
     NEXT, you give … consent to contact you … Consent is not required to check in").
   - On NEXT: look up the customer by phone.
     - **Known** → greet by name; if `points_balance` ≥ redeem threshold, show the
       "you can redeem" reminder. Skip to step 3.
     - **Unknown** → go to step 2 to capture the name.
2. **Name entry** (new customers only) — "Enter name" / "Please enter your full name",
   text field, NEXT.
3. **Service selection** — "What services do you want to choose?" Category header
   (e.g. "Manicure Fastboy") with checkbox list of services (e.g. "Regular Manicure").
   Buttons: **SKIP** or **NEXT** (services are optional).
4. **Technician selection** — "Please choose your preferred staff, but if you walk in
   you might have to wait…". Grid of technician avatars (initial in a purple circle +
   name). Buttons: **SKIP** or **NEXT** (tech is optional).
4b. **Payment** (`/kiosk/payment`, after services, **required — no skip**) — "How much did
   you pay today?" Two columns like the phone screen: the **left** has the amount (shown
   very large; max `$999.99`), one line of guidance ("Type the amount" → "How did you
   pay?") and two **Cash** / **Card** tiles (compact icon-beside-word style; Cash is a
   green tile, Card a brown one, each with its drawn icon, `PaymentMethodIcon`); the
   **right** is the keypad (cash-register style: `4550` → `$45.50`). The tiles are flat
   grey until an amount is typed, then take their colour (no animation, no numbered
   steps). Tapping a tile records the amount and goes to the success screen. An outlined
   "Split between cash and card" button opens split mode (up to 4 parts as chips under the
   tiles, and a pinned bottom bar with the split's own total, a red-outlined "Cancel
   split" and NEXT). Entries stay in the flow state and are saved right after the check-in
   is created (`record_checkin_payments` RPC). No totals are shown on the kiosk.
   **Rewards are offered here** (points redeem / birthday / standing promo, one per visit),
   as rows above the amount, before the money is recorded, so the saved payment is the
   discounted one. The keypad types the **full price**; with a reward the amount to pay is
   rounded to a **whole dollar** (.50 and up rounds up: `amountAfterReward` in
   `src/lib/reward.ts`), and $0 shows "Nothing to pay – NEXT" and saves no payment.
   Eligibility uses the customer as they will be after this check-in (`previewCustomer`), so
   9 points already unlocks a 10-point reward. Picking a reward only selects it
   (`flow.reward`): points are spent on the success screen. A split with a reward divides the
   fixed amount to pay, and NEXT needs $0 left.
5. **Success** — green check, "You have checked in successfully!", and the customer's
   points. The check-in is created here (status `waiting`, +1 point), then the reward picked
   on the payment step is redeemed and shown as "✓ Redeemed". No rewards are offered here
   (the payment is already recorded). If the redeem fails, the check-in and payment stand and
   a notice offers "Try again". Stays until **Done** (no per-screen countdown).

**Returning the same day**: a known customer who already checked in today and enters
their number again goes to `/kiosk/welcome-back` — points, tier, and any reward they could
still use, with "Ask our staff to use it today" (hidden if they already took one today: one
reward per visit, via the `customer_today_status` RPC, migration `0018`). It has no Redeem
button: the visit is already paid, so an admin records it as a refund. No second check-in.

**Idle timeout**: one kiosk-wide timer (`KioskIdleGuard`) — after 2 min untouched on any
step, a "Still there?" prompt counts down 15 s, then the flow resets to the phone screen.
Any tap/key restarts the wait; the empty phone screen has no timer. Screens must not add
their own auto-return countdowns.

On success, create the `checkin` with status `waiting` (creating the customer first if
new), and fire the confirmation SMS. Redeeming a reward keeps the visit's +1 point.

### Other flows

- **Queue (staff)**: live list of `waiting`/`in_service` checkins via Supabase
  Realtime. Staff assign a tech, move to `in_service`, then `completed`.
- **Loyalty**: award points on `completed` checkin; balance shown at check-in and on
  the success screen.
- **SMS**: send confirmation on check-in and a "your turn / table ready" notification,
  triggered server-side via the `send-sms` Edge Function.

## Conventions

- **TypeScript strict**; no `any`. Derive types from the DB schema where possible.
- **Supabase is the source of truth**: all schema changes go through a migration in
  `supabase/migrations/`. Do not edit tables only in the dashboard.
- **`supabase/schemas/` is the readable copy of the schema** (one file per table, function
  and type, in the Supabase CLI's declarative layout; `declarative_schema_path` in
  `supabase/config.jsonc`). Read it to see an object's current definition instead of tracing
  it through the migrations. It is never applied: `db start`, `db reset` and the hosted
  `db push` only run `supabase/migrations/`. To change the schema, edit the files there and
  run `yarn db:migration <name>`, which writes a migration with just the difference; review
  it (add `if not exists` / `drop … if exists` guards where a half-applied push would
  otherwise break a re-run), apply it, then `yarn db:types`. Data changes are written by hand.
  CI fails a PR where the folder and the migrations differ. Don't rewrite the folder with
  `db schema declarative generate --overwrite` without re-checking
  `public/tables/app_settings.sql`: its two range constraints are written with `BETWEEN`, as
  the migrations do, because the generator's own spelling of them reads back as a change.
- **Generated database types**: `src/types/database.types.ts` is generated from the local
  database by `yarn db:types` (never hand-edit it) and types the Supabase client
  (`getSupabase()` returns `SupabaseClient<Database>`), so table, column and RPC argument
  names are checked at compile time. Re-run it after every migration and commit the result;
  CI fails a PR where it is out of date. RPC arguments that default to null in SQL are typed
  optional: pass `undefined` (not `null`) for "none". The hand-written row types in
  `src/types/index.ts` are still what the mappers use.
- **Hosted migrations go through CI** (`.github/workflows/ci.yml`): every PR runs typecheck,
  lint, build and a from-scratch apply of all migrations; a push to `main` (or a manual run
  on `main`) then runs `supabase db push --remote --yes` against the hosted project (secrets
  `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_ID`, `SUPABASE_DB_PASSWORD`; GitHub environment
  `production`). Don't run `db push` by hand, and never edit a migration that has reached
  `main` — add a new one.
- **Row Level Security is required** on every table before it ships. Kiosk uses a
  limited anon/public path; staff routes require an authenticated session.
  - **Intentional exception — anon self-serve RPCs are unauthenticated.** The kiosk
    `redeem_points(customer_id, program_id)` and `claim_birthday(customer_id)` RPCs are
    `SECURITY DEFINER`, granted to `anon`, and take only a customer id — no phone/session
    check (see `0012_drop_phone_check.sql`). This means anyone with the public anon key can
    redeem/claim for any customer by UUID. It's an **accepted product tradeoff** (low blast
    radius: lost loyalty points, not money or data) chosen for kiosk simplicity — do NOT
    "fix" it as a security bug. To lock it down later, re-add a phone/ownership check
    (the `0011` migration is the template) or move redemption behind an authenticated path.
- **Secrets** (ClickSend username/API key, service-role key) live only in Edge Function
  env vars and `.env` (gitignored) — never in client code or committed files.
- **Data access** goes through hooks in `src/lib/queries/`, not inline Supabase calls
  in components.
- Prefer small, focused components; keep the kiosk flow’s steps as separate route
  components.

## Commands

This project uses **yarn** (not npm). `.yarnrc` sets `--ignore-engines` because a
transitive dev dep declares an overly narrow Node range; installs work with plain
`yarn install`.

- `yarn` / `yarn install` — install dependencies
- `yarn dev` — start the Vite dev server
- `yarn build` — production build
- `yarn lint` / `yarn typecheck` — lint and type-check
- `yarn test` / `yarn test:watch` / `yarn test:coverage` — unit and component tests (Vitest,
  `src/**/*.test.ts(x)`, no database: `src/test/fakeSupabase.ts` stands in for the client).
  Coverage must stay at 100% on the files listed in `vitest.config.ts` (the payment, reward and
  refund feature); add a file to that list when it gets tests.
- `yarn test:e2e` — Playwright tests in `e2e/` against the **local** stack (`yarn db:start`
  first; once per machine: `npx playwright install chromium --only-shell`). They start their own
  dev server on port 5199, always point it at the local database, and only create / delete rows
  named `E2E …`. Includes the refund RPCs' permissions and a check that the SQL and TypeScript
  reward rounding agree.
- `yarn db:start` / `yarn db:stop` / `yarn db:status` — local Supabase in **Docker**
  (CLI is a devDependency; config in `supabase/config.jsonc`, ports 553xx)
- `yarn db:reset` — wipe the local DB and re-apply migrations + seeds
- `yarn db:migration <name>` — write a migration for what changed in `supabase/schemas/`
- `yarn db:types` — regenerate `src/types/database.types.ts` from the local database
- `yarn dev` uses the local stack via `.env.development.local`; `yarn dev:remote` uses
  the hosted project in `.env`. Seeded logins: `admin@galaxy.local` / `staff@galaxy.local`,
  password `galaxy-local` (`supabase/seed.local-users.sql`). See SETUP.md.
  `yarn db:seed:report` loads a year of tagged sample activity for testing the admin Report
  (`supabase/seed.local-report.sql`; `yarn db:seed:report:clear` removes it).

## Notes for Claude

- **Status**: connected to Supabase. The kiosk flow (phone → name → services → tech →
  success) and an **admin area** (`/admin`) are built and run against a real Supabase
  project. See **SETUP.md** for creating the project, applying migrations, and making an
  admin user. Mock data is gone — all data access is via `src/lib/queries/` hooks.
  - **DB**: `supabase/migrations/0001_init.sql` (tables + base RLS) and
    `0002_admin_auth_rpcs.sql` (profiles/`is_admin`, kiosk `SECURITY DEFINER` RPCs
    `lookup_customer_by_phone`/`create_checkin`, notifications, tightened admin-only
    policies). Anon has **no blanket customer access** — the kiosk touches `customer`
    only through those RPCs.
  - **Auth**: Supabase email/password + a `profile.is_admin` flag. `AuthProvider` +
    `RequireAdmin` gate the admin routes.
  - **Admin**: customers list/detail, CSV import (preview + dedupe by phone) / export,
    and a Loyalty settings page (the kiosk's left-side card is now configurable).
  - **Notifications (SMS only, no email)**: real delivery via **ClickSend**.
    `queueNotification` (`src/lib/notifications.ts`) invokes the
    `supabase/functions/send-notification` Edge Function (Deno), which sends via the
    ClickSend REST API and records the result (`sent`/`failed`, or `stubbed` if creds are
    absent) in the `notification` table. To go live: `supabase functions deploy
    send-notification` and `supabase secrets set CLICKSEND_USERNAME=... CLICKSEND_API_KEY=...`.
    The check-in confirmation already fires through it. `send-notification` accepts either
    a built-in `template` (check-in messages) or a fully-rendered `message` (marketing);
    shared ClickSend/insert logic lives in `supabase/functions/_shared/sms.ts`.
  - **Marketing SMS (admin)** — *hidden for now* (removed from the admin menu and
    routes, not used in the near future; page files, tables and the birthday-SMS job are
    kept, see `AdminLayout.tsx`): reusable **SMS templates** (`sms_template` table, `{{name}}`
    / `{{reward}}` placeholders) managed at `/admin/sms-templates`, and a **campaign** sender
    at `/admin/marketing` that texts a chosen template to selected customers. Recipients are
    **restricted to opted-in customers** (`customer.marketing_consent`) — enforced in the UI
    and re-checkable server-side. Sends go one-per-recipient through `send-notification` with
    `kind='marketing'`.
  - **Birthday auto-SMS**: a `send-birthday-sms` Edge Function texts customers whose birthday
    is today (consented, not already texted this year via `customer.birthday_sms_year`),
    interpolating the customer's **tier-based birthday percent** (see below) into the
    `kind='birthday'` template. A daily **pg_cron** job (`daily-birthday-sms`, 09:00 UTC,
    migration `0004`) invokes it via `pg_net`, reading the function URL + service-role key
    from the `app_secret` table. To go live: `supabase functions deploy send-birthday-sms`
    and `insert into app_secret values ('edge_url','https://<ref>.functions.supabase.co'),
    ('service_role_key','<service-role-key>');`
  - **Loyalty**: multiple active programs supported (kiosk carousel + one redeemable promo
    each); rewards are **fixed `$` or `percent` off** (`reward_type`/`reward_value`, see
    `formatReward` in `src/lib/reward.ts`). Points are awarded +1 per check-in —
    including visits where a points reward is redeemed (redeeming keeps the +1).
    A points reward is redeemable at the threshold (`balance >= pointsPerReward`)
    on both the kiosk and admin.
  - **Customer tiers** (`src/lib/tier.ts`): a tier is **earned** from `lifetime_points`
    (**New** < 5, **Regular** 5–19, **VIP** ≥ 20) but **maintained** by activity. The
    effective tier is **persisted** on `customer.tier` (migration `0017`) and **decays one
    level per monthly review** when a customer's non-cancelled check-ins in a trailing window
    fall below a threshold (fewer than `vip_min` visits → VIP→Regular; fewer than `reg_min` →
    Regular→New). The window + thresholds live on `app_settings`
    (`tier_window_months`/`tier_vip_min_visits`/`tier_regular_min_visits`, admin **Settings**
    page). **Both visit thresholds default to 0 = decay PAUSED** (a 0 threshold "allows" that
    tier for everyone, so nobody is downgraded) — this ships the feature off so imported
    customers (whose check-in history is incomplete — one synthetic visit) aren't wrongly
    decayed on incomplete data; raise them (e.g. 5 / 3) once real check-in history has built up.
    The rule lives once in SQL (`next_tier` = step one level toward
    `min(earned, activity-allowed)`); `create_checkin` recomputes the checking-in customer
    (prompt upgrades) and the `monthly-tier-review` pg_cron job (`run_tier_review`, 1st of month
    10:00 UTC) decays the inactive. **Read `customer.tier`, not `customerTier(lifetime_points)`**,
    for display/rewards — the latter is only the earned ceiling. Shown as a badge in the admin
    customer list/detail (with a "↓ Lowered for inactivity" chip on detail when the stored tier
    is below the earned one). Every move — automatic or manual — is logged to `tier_change` (all
    in migration `0017`) and listed on the admin **Tier changes** page (`/admin/tier-changes`),
    which shows the automatic-schedule status (next run + paused/active) and a **Preview review**
    flow: `admin_preview_tier_review` (dry run, with a visits-in-window filter + last-visit
    column + 100/page paging) → unselect → `admin_apply_tier_review(ids)` applies only the chosen
    customers. The customer detail page shows visits-in-window + a decay-risk note, and
    an admin can **manually set + lock** a tier (`customer.tier_locked` via `admin_set_tier`): a
    locked customer is pinned and skipped by both decay and upgrade. Prefer locking (or editing
    `lifetime_points`, the earned ceiling) over a raw unlocked tier set, which the one-step engine
    would otherwise move again.
  - **Birthday discount by tier**: the birthday (`date_window`) reward's percent off is chosen
    by the customer's tier, **not** by the program's `reward_value` (which is ignored for
    birthday programs). The three percents (defaults New 10% / Regular 15% / VIP 20%) live on
    `app_settings` (`birthday_percent_{new,regular,vip}`, migration `0015`) and are editable on
    the admin **Settings** page. `useEligiblePromotions` (kiosk) and `send-birthday-sms` both
    pick the percent from the customer's **stored, decayed** `customer.tier`
    (`birthdayPercentForTierName`), so a lapsed VIP who returns only for their birthday gets the
    percent their current standing warrants — the kiosk reward card, the admin customer detail
    (a "🎂 N% off birthday" chip), and the birthday SMS all show the same percent.
  - **Report** (`/admin/report`, last item of the main admin menu): check-ins vs the previous
    period, new vs returning customers, takings (cash / card, from the `payment` table), busiest days and times, top services (by times
    picked — no prices or payment data), and rewards redeemed ($ for fixed rewards only).
    `useReport` (`src/lib/queries/useReport.ts`) read through admin RLS and aggregate in the browser
    (local time) — no migration. The shop records a visit at **checkout**, so the hour
    charts show an estimated check-in time by default (checkout − `ARRIVAL_SHIFT_HOURS`,
    1 h), with a toggle back to the checkout time. Filters live in the URL (`?period=30&branch=…&time=checkout`). Clicking a day on the per-day
    chart opens that day's report (a history push; a "← Back to …" link returns).
    While a period is still running, the comparison stops at the same point ("this time yesterday"). Redeems carry no check-in/branch, so with a branch
    filter a redeem counts where that customer checked in the same day; the reward
    labels rely on the `Redeemed: ` / `Reward: ` / `Birthday discount claimed` reasons.
  - **Payments / takings** (migration `0020`): the `payment` table holds one row per cash or
    card entry (`amount_cents`, `method`, `paid_at`, optional `checkin_id`/`customer_id`/
    `branch_id`/`note`). It is **admin-only** (single `admin manages payment` policy — staff
    can't read takings); the kiosk writes through the `SECURITY DEFINER`
    `record_checkin_payments(checkin_id, payments jsonb)` RPC, which copies customer + branch
    from the check-in, only accepts a check-in from the last hour, and is a no-op if the visit
    already has payments (safe retry). Admin: there is **no separate takings page** — the
    **Report** has a **Takings** section (`ReportTakings.tsx`: Cash / Card / Total for the
    report's period + branch, one line per day on a multi-day period, and, when there are
    any, a link to view / fix payments with **no check-in**, e.g. left by a deleted customer —
    none can be added there), and the **Check-ins** page has a **Paid** column that opens
    a visit's payments to add or fix them (a payment added there takes the visit's time, so it
    counts on the visit's day). Hooks in `src/lib/queries/usePayments.ts`, the shared dialog in
    `src/routes/admin/paymentParts.tsx`, money in cents (`formatMoneyCents`). The same-day
    welcome-back path has no payment step.
  - **Reward refunds** (migration `0022`): a reward used AFTER the visit was paid. The
    payment row is never changed; an admin redeems against a **selected check-in** and the
    money given back is a `reward_refund` row linked to it (method chosen by the admin, who
    and when recorded), counted on the **visit's** day (`paid_at`). Written only by the
    `SECURITY DEFINER`, admin-only RPCs `admin_refund_reward` (spends the reward and records
    the refund in one transaction; works out the amount itself with the same whole-dollar
    rounding as `amountAfterReward` — keep the two in step) and `admin_undo_reward_refund`
    (gives the points / yearly claim back, keeps the row with `undone_at`, and rewords the
    redeem's reason to `Undone: …` so it stops counting). One refund in force per visit; its
    payments can't be edited until it is undone. UI: "Use a reward on this visit" in the
    Check-ins **Paid** dialog, and a check-in picker in the customer page's redeem / birthday
    dialogs (`src/routes/admin/refundParts.tsx`, hooks in `useRewardRefunds.ts`). The Report's
    takings are payments less refunds: anything new that sums payments must subtract them.
  - **Not yet built**: staff live queue / status transitions, and awarding points on
    `completed` (points are currently granted at check-in, not completion).
- The directory layout above still holds, now with `src/routes/admin/` and `src/lib/auth/`.
- When adding a feature that touches data, add/adjust the migration AND the RLS policy
  in the same change.
- Treat the kiosk UI as running unattended on a shared tablet: no dead ends, a clear
  "start over" path, and no exposure of other customers' data.
