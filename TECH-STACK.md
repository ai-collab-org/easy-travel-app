# Tech Stack — Loan Follow-Up Board

**Status: DRAFT**
**Inputs:** `PRD.md` (what we build, for whom) + the stated scale: **100 users**.

This document answers one question only: **what do we build it with, and why that?** Every choice below is paired with the constraint that forced it. Where a choice is only a preference, it is not in this document.

**Sources checked at write time:** Supabase pricing and auth rate limits (`supabase.com/pricing`, `supabase.com/docs/guides/auth/rate-limits`), Cloudflare Pages limits (`developers.cloudflare.com/pages/platform/limits`), Vercel pricing (`vercel.com/pricing`). Numbers quoted are from those pages on 10 Nov 2026.

---

## 0. The number that decides everything: 100 users

Design for what 100 users actually produce, not for a hypothetical million. The working estimates:

| Quantity | Estimate | Why |
|---|---|---|
| Named users | 100 | Stated scale |
| Peak concurrent users | ~20 | Collections work is daytime, phone-bound |
| Active loans on the board | 5,000 | A small lender's book; validate against **PRD Q15** |
| Call logs per day | ~1,500 | 100 users × ~15 logged calls a day |
| Call logs retained, 3 years | ~1.2M rows | Append-only history |
| Database size after 3 years | < 250 MB (estimate) | ~1 KB per log plus indexes |
| Real-time events per day | ~1,500 | One per logged outcome |
| Initial page payload | ~300 KB (estimate) | SPA bundle + board data |

Conclusions that fall out of this table:

- Storage is not a problem. 250 MB against Supabase Free's 500 MB ceiling means the database will not force an upgrade for years.
- **Events are the real currency.** 1,500 outcome events a day is trivial. Broadcast each event to all 100 users and it is 4.5M messages a month against a 2M free quota. Broadcast only to the ~20 users actually online and it is ~0.9M a month. The free tier survives only if the real-time channel is scoped to live sessions, not every row sent to everyone.
- **Egress, not storage, is the first usage quota you can plausibly hit.** 300 KB × 100 users × 3 sessions a day is ~2.7 GB a month against 5 GB. A chatty polling loop or a saved-offline cache pushes it over.

This is the whole point of the exercise: at 100 users the constraints are about discipline (how many messages, how much data moved), not about capacity.

---

## 1. Stack at a glance

| Layer | MVP (free) | Production (paid) | How it changes |
|---|---|---|---|
| Database | Supabase Postgres (Free) | Supabase Postgres (Pro) | Config / billing — same engine, same schema |
| Auth | Supabase Auth, email + password, invite-only | Same, optionally magic link via custom SMTP | Config + small UI change — not a rewrite |
| Frontend | React + TypeScript + Vite SPA | Same | No change |
| UI | Tailwind CSS + shadcn/ui (Radix) | Same | No change |
| Hosting | Cloudflare Pages (Free) | Cloudflare Pages (Free, or Pro for build concurrency) | Config / billing |
| Server functions | Postgres functions called over RPC | Same | No change |
| Real-time | Supabase Realtime, Postgres Changes on `loans` | Same, moved to Broadcast only if message volume demands | Moderate (trigger + channel) — not a rewrite |
| Backups | Nightly logical dump to object storage (Free has none) | Supabase Pro daily backups | Config — and this is the reason to go Pro |
| CI / migrations | GitHub Actions + Supabase CLI | Same | No change |

The shape is deliberately boring: **one database that is also the backend, one static frontend, one host.** No separate app server, no container platform, no queue, no cache tier, no search cluster. Each of those would be a second free-tier clock and a second thing to operate for 100 users.

---

## 2. The layers

### 2.1 Database — Supabase Postgres

**Choice:** A single Supabase Postgres project is the system of record: loans, call logs, stages, users, totals, and access rules.

**Constraint that forced it:** The PRD demands (a) money held exactly, (b) a total that must reconcile to the rows at all times, (c) an atomic "log outcome + move stage + settle" operation, (d) per-person access to notes, and (e) "the moment" updates across users. All five want one transactional relational store with strong typing, SQL aggregates, row-level security, and change events. Postgres gives all five; nothing else on a free tier gives all five in one place.

**Rejected, and why:**
- **SQLite / a local file** — no shared multi-user access, no row-level security, no real-time. Fails the first requirement.
- **Firestore / Firebase** — no SQL aggregates or multi-row transactions that match the mental model of a financial total; vendor-specific query model; leaving it is a rewrite. The total must be computed from rows in one place, and SQL is the honest place.
- **MongoDB** — documents fit notes, not money, stages and audit history. Aggregation pipelines for a simple sum are ceremony.
- **A separately hosted Postgres (RDS, Neon, Railway) plus separate auth and real-time vendors** — three vendors, three free tiers, three sets of limits, for 100 users. Supabase bundles the four services into one project, which is precisely what the "one project" rule asks for.
- **A data warehouse / analytical store** — there is no analytics requirement. The live total is an operational number, not a report.

**MVP vs production:** identical engine and schema. Supabase Free → Pro is a billing change, not a migration. The only production database changes are backups (2.8) and, if ever needed, a larger compute size (a slider).

**What the schema must get right now** (because these are the expensive-to-change parts — see section 7):
- Money as `numeric(12,2)`, **never** floating point, with a single currency code. Sums computed in SQL, never in the browser.
- `loans` holds borrower name, loan reference, phone, amount owed, due date, stage, last contact time, last caller, settled time.
- `call_logs` is **append-only**: caller, outcome, note, promised date, stage before, stage after, timestamp. No updates, no deletes by callers; corrections are new rows. This is the audit trail and the answer to "what was said."
- A `stage_transitions` table holds the allowed from→outcome→to rules as **data, not code**, because PRD **Q6/Q7** are unanswered and will change. Answering the client's stage question becomes a data change, not a deploy.
- `is_quiet` is derived from `last_contact_at` (null = never called = quiet). `days_behind` is derived from `due_date`. Derived values are computed in a view so they cannot go stale.

```mermaid
erDiagram
  profiles ||--o{ call_logs : "writes"
  loans ||--o{ call_logs : "history"
  loans {
    uuid id PK
    text borrower_name
    text loan_reference
    text phone
    numeric amount_owed
    date due_date
    stage stage
    timestamptz last_contact_at
    uuid last_caller_id FK
    timestamptz settled_at
  }
  call_logs {
    uuid id PK
    uuid loan_id FK
    uuid caller_id FK
    outcome outcome
    text note
    date promised_date
    stage stage_from
    stage stage_to
    timestamptz created_at
  }
  stage_transitions {
    stage from_stage
    outcome outcome
    stage to_stage
  }
  profiles {
    uuid id PK
    text full_name
    text role
  }
```

**Named views:** `board_loans` (active loans + days behind + quiet flag + last note) and `board_summary` (total outstanding, active count, quiet count). One source for the headline number, so the board and the total can never disagree.

---

### 2.2 Authentication — Supabase Auth, email + password, invite-only

**Choice:** Supabase Auth with email and password, public sign-up disabled, users created by an administrator.

**Constraint that forced it:** The PRD requires **named users** ("who called last") and per-person access to notes, for a closed internal team of ~100. That needs managed identities and an identity that Row-Level Security can trust — `auth.uid()` — in the same project as the data. Supabase Auth provides it with 50,000 MAU included on Free; 100 users is 0.2% of that.

**The specific trap avoided:** Supabase's built-in email sender allows **2 emails per hour** per project. Magic links and password resets for 100 people would hit that immediately. So the MVP uses password auth, which sends no email after accounts exist, and account creation happens in the admin context. Magic links become viable later by attaching a custom SMTP provider (free tiers exist, e.g. 3k emails/month), which is a configuration change plus a login-screen change.

**Rejected, and why:**
- **Auth0 / Clerk / WorkOS** — a second vendor and a second bill for 100 internal users, and another identity the database has to trust.
- **Roll-your-own auth** — password hashing, reset flows, session handling and rate limiting are exactly where security bugs live. Not for a financial tool.
- **Social login** — collectors are a closed internal group; no consumer onboarding, no benefit.
- **Magic link at MVP** — correct long-term, blocked now by the 2-emails/hour built-in limit.

**Access model:** `profiles.role` distinguishes caller from lead. Row-Level Security: every authenticated team member reads the active board; callers write their own logs; correction and loan-metadata rights follow **PRD Q16** (default: append-only corrections, leads may annotate). The service key never touches the browser (AGENTS.md §8).

**MVP vs production:** password → optional magic link over custom SMTP. Config + small UI change. Not a rewrite.

---

### 2.3 Frontend framework — React + TypeScript + Vite

**Choice:** A single-page React app written in TypeScript, built with Vite. Tailwind CSS for styling, shadcn/ui (Radix primitives) for the few controls that need accessibility. TanStack Query for server state; TanStack Table only if the book outgrows a simple list.

**Constraint that forced it:** The PRD is one internal screen, no public pages, no search-engine need, no server-rendered content. It must feel instant, work at 375 px, and be cheap to host. A client-rendered bundle served from a CDN is the cheapest thing that satisfies every one of those. TypeScript earns its place because money, stages and outcomes are closed sets that should fail at compile time, not at 3pm in a live total.

**Rejected, and why:**
- **Next.js** — server rendering and routing exist to serve public, indexable, multi-page sites. None of that is in the PRD. It also drags in a server layer (and Vercel's commercial plan, see 2.4) to do a job the database already does.
- **SvelteKit / Nuxt / Angular** — all capable; none has an advantage here, and all are a heavier hiring and onboarding story for a 100-user internal tool.
- **Plain HTML + hand-written JavaScript** — the board has real state (live totals, stage transitions, optimistic-free confirmation, phone layout). Hand-rolling it invites bugs in the one place that must be exact.
- **A heavy enterprise component kit (MUI, Ant)** — the design guidance calls for a bold, custom, on-brand screen, not a default grid. Tailwind + Radix gives accessible primitives without imposing a look.

**MVP vs production:** no change. The same bundle is served in both.

**Phone width is a stack decision, not a polish task:** the board is built at 375 px first because the caller logs outcomes between calls (PRD **A22**). That is a build-order rule, not a framework choice.

---

### 2.4 Hosting — Cloudflare Pages (Free)

**Choice:** Cloudflare Pages hosts the static frontend on its free plan, with a custom domain and HTTPS.

**Constraint that forced it:** The app is a static bundle. It needs a free host that **allows commercial use**, has generous egress, and has no server to run. Cloudflare Pages Free gives 500 builds/month, 100 custom domains, 20,000 files, and no per-request bill for static assets.

**Rejected, and why:**
- **Vercel Hobby** — explicitly "for personal, non-commercial use." This is a paid business tool, so the honest Vercel path is Pro at $20/seat/month. That is a real cost for a static site that needs nothing from Vercel. Rejected on the commercial-use constraint, not on quality.
- **Netlify Free** — a legitimate near-tie (commercial use allowed). Cloudflare wins on free egress headroom, which section 0 shows is the quota most likely to move.
- **Self-hosting / a VPS** — patching, TLS, and uptime for 100 users is unpaid work. Rejected.
- **Vercel / Netlify for server functions** — there are no app-server functions to host (2.5). Static is the whole job.

**MVP vs production:** none. If build concurrency ever matters (it will not at this scale), Cloudflare Pro is a billing change.

---

### 2.5 Server functions — Postgres functions over RPC

**Choice:** All writes with rules go through a small set of **Postgres functions** invoked from the client: `log_outcome`, `settle_loan` (or settlement as an outcome), `create_loan`, `update_loan_metadata`. Each runs as one transaction. Direct table writes are denied; the functions validate and either succeed wholly or reject with a clear reason.

**Constraint that forced it:** PRD section 1 requires "logging an outcome moves the row to its next stage" and "the total drops the moment a loan is settled" to be true **together, atomically**. If the client writes the log and then updates the loan in a second call, a dropped connection leaves a logged call with an unmoved stage, or a settlement with a stale total. A single database function makes the whole operation one commit. It also keeps validation unbypassable — the browser cannot skip a required note or invent a stage — which is AGENTS.md §3 at the data layer.

**Why not a conventional function layer:**
- **Next.js API routes / Vercel Functions** — a second deploy target, a second free-tier clock, and the commercial-plan issue in 2.4, all to wrap what a transactional function does natively.
- **Supabase Edge Functions** — real, and the right home for *later* external integrations (webhooks, imports, the weekly note). For core writes they add a network hop without buying transactionality. Reserved, not adopted.
- **A separate Node/Go service** — an entire application server to deploy, monitor and patch for 100 users. Rejected as enterprise instinct.

**Security discipline:** functions are `security definer` with a fixed `search_path`, and each checks `auth.uid()` and the caller's role before writing. RLS on tables is the backstop; the functions are the only door.

**MVP vs production:** no change. Adding Edge Functions later for integrations is additive, not a rewrite.

**The honest tradeoff:** business logic in SQL is less familiar to many frontend developers and needs its own test fixtures. At this scale and this rule density (four functions), the transaction guarantee is worth more than the ergonomics.

---

### 2.6 Real-time — Supabase Realtime, scoped to live sessions

**Choice:** The caller's own write returns the new total in the function's response, so their screen updates synchronously. Everyone else subscribes to Postgres Changes on `loans` and refetches `board_summary` (debounced) on an event. No polling.

**Constraint that forced it:** "the totals change at once" and "logging an outcome moves the row" require other users to see a settlement without refreshing. 100 users and ~1,500 events/day fit inside the free real-time quota **only if** you broadcast to live sessions, not to every user or every table. Supabase Free includes 200 concurrent connections and 2M messages/month; the estimate in section 0 is ~0.9M/month at realistic concurrency.

**Rejected, and why:**
- **Polling every few seconds** — simple, but it either goes stale (violating "at once") or burns egress and request volume. Section 0 shows egress is the close quota.
- **A custom WebSocket/SSE server** — infrastructure to build and operate for a feature Supabase already provides.
- **Subscribing to `call_logs` as well as `loans`** — doubles the message count for no visible benefit; the loan row already carries last contact, stage and settled state.

**MVP vs production:** start on Postgres Changes (zero extra moving parts). If message volume approaches the free ceiling, move to a database trigger that emits one **Broadcast** per outcome to a single board channel. That is a trigger plus a client channel change — moderate, not a rewrite. Pro raises the ceiling to 5M messages/month and 500 concurrent connections anyway.

---

### 2.7 Validation, money and audit (feature-driven)

The PRD's features specifically demand four things the stack must guarantee:

| Demand from the PRD | Stack guarantee |
|---|---|
| Total must reconcile to the rows | One SQL view sums active rows; the client never computes the headline |
| Bad records must be rejected (AGENTS.md §3) | `NOT NULL`, `CHECK (amount_owed >= 0)`, enum stages/outcomes, required note, and a function that raises a named error with a reason |
| Every change is traceable ("who called last") | Append-only `call_logs`, `auth.uid()` on every row, no caller updates/deletes |
| Money must not drift | `numeric(12,2)`, single currency, sums in SQL, no floats anywhere |

**Rejected:** soft-deleting notes (destroys the audit trail), editable history (same), client-side totals (two users, two numbers), and free-text stages (a typo silently breaks a total).

---

### 2.8 Migrations, CI, backups, monitoring

**Choice:** Supabase CLI migrations committed to the repo; GitHub Actions applies them to the single hosted project and deploys the static site to Cloudflare Pages. Nightly logical backup if on Free; Supabase Pro daily backups at production. Supabase logs plus a free error tracker for the frontend.

**Constraint that forced it:** The instruction is one Supabase project, so there is no separate staging project to catch a bad change. Versioned, reviewable migrations are the only rollback path. And Free has **no automatic backups** — unacceptable for a system holding collections balances and borrower statements.

**Rejected:**
- **Editing schema in the dashboard** — no history, no review, no rollback. Rejected.
- **A second project as staging** — forbidden by the one-project rule, and it would consume the free plan's second slot. Local Docker is the staging substitute.
- **A full APM stack** — 100 users do not justify it; logs + errors are enough.

---

## 3. The one-Supabase-project rule, made concrete

- **One hosted project only.** It is production.
- **Local development is the Supabase CLI running the whole stack in Docker.** That is not a hosted project, so it does not consume the free plan's two-project allowance and does not violate the rule.
- **No staging project.** Migrations are written and run locally first, reviewed, then applied to production during low traffic. A sanitized copy of production data can be pulled locally for realistic testing.
- **Branching is not used at MVP.** It is a paid Pro feature and unnecessary at this scale; if adopted later it is still one hosted project with ephemeral branches.
- **The cost of this rule:** no true staging against production-like state. That is a deliberate tradeoff, mitigated by local-first migrations, narrow functions, and backups.

---

## 4. Free-tier limits, exact numbers, and what forces you off

| Limit (Supabase Free) | Value | Will 100 users hit it? | What to do |
|---|---|---|---|
| Database size | 500 MB | No — ~250 MB after 3 years | Nothing |
| Egress | 5 GB/month | **Possibly** — ~2.7 GB estimated; polling or heavy assets push it over | Keep the bundle small; no polling; Pro gives 250 GB |
| Realtime concurrent connections | 200 | No — ~20 peak | Nothing |
| Realtime messages/month | 2M | **Possibly** — ~0.9M at live-session scoping; 4.5M if broadcast to all 100 | Scope the channel; Pro gives 5M |
| Edge Function invocations | 500k/month | Not used at MVP | Add only with integrations |
| Auth MAU | 50,000 | No — 100 | Nothing |
| Projects | 2 active | N/A — using one | Stay on one |
| Pausing | After 1 week of inactivity | No with daily use; **yes over a quiet holiday** | Pro never pauses |
| Automatic backups | **None** | **Yes — this is the real one** | Pro daily backups, or a nightly logical dump |
| Log retention | 1 day | Marginal for debugging | Pro gives 7 days |
| Compute (Free) | Shared CPU, 500 MB RAM | No — 100 users is light | Pro Micro (1 GB) is ample |

**The exact limit that forces you off Free is not any of the scale numbers. It is the absence of backups.** A system that holds live collections balances and borrower statements cannot launch without a restore path. Everything else on this list is headroom you can measure and watch.

So the honest plan is: **build and test on Free; launch on Pro at $25/month.** That is 6% of the monthly revenue one client pays, and it buys daily backups, no pausing, 250 GB egress, 5M real-time messages and 7-day logs. If the client insists on Free at launch, the fallback is a scheduled nightly logical dump to free object storage — buildable, but you are now operating your own backup system, which is exactly the kind of infrastructure this document is trying to avoid.

---

## 5. MVP vs production: what is a switch and what is a rewrite

**Config switch / billing change (safe, reversible):**
- Supabase Free → Pro.
- Supabase compute size (Micro → Small), if ever needed.
- Email/password → magic link with custom SMTP.
- Cloudflare Pages free → paid (build concurrency only).
- Environment variables, custom domain, RLS policy edits, new indexes.
- Adding Supabase Edge Functions for external integrations.

**Moderate change (a day or two, no data migration):**
- Postgres Changes → Broadcast for real-time.
- Adding a closed-loan view (PRD **Q9**) — new view and route, same tables.
- Adding promised-date handling (PRD **Q21**) — new derived state and rule rows.

**Rewrite (the ones that matter):**
1. **Leaving Supabase for a different backend.** Auth flows, RLS as application code, real-time client, and every RPC become new work. Mitigation: the data is plain Postgres, and business rules live in versioned SQL, so the data and logic survive. This is the vendor-lock cost, and it is real.
2. **Replacing the SPA with a server-rendered framework.** Contained to the frontend, but a genuine rewrite. Only forced if public, indexable pages appear — not in the PRD.
3. **Chasing "one page" past its limit.** If the book is far larger than **PRD Q15** assumes, server-side pagination and a different board UI are a frontend rewrite.
4. **Changing what the data means** — amount owed, days behind, settled, stage model. A data migration plus recomputation of history. This is the worst one; see section 7.

---

## 6. What would change this stack

Only four facts would force a different architecture, and none of them is "more features":

1. **The book is six figures of loans, not thousands.** Then "one page" needs a server-side query model and virtualization; the database stays, the frontend changes.
2. **Borrowers must interact with it.** Then it stops being an internal board, and auth, hosting and public pages all change. The PRD says internal only.
3. **External systems must push and pull continuously.** Then Edge Functions and a queue enter — additive, not a replacement.
4. **Regulation demands data residency or an audit regime the platform cannot meet.** Then the database host changes, and section 5's first rewrite applies.

Until one of those is true, adding infrastructure is cost without a constraint.

---

## 7. The decision most expensive to reverse

**The data model and the meaning of its numbers: what a "loan" row is, what "amount owed" includes, what "days behind" counts from, and what "settled" means.**

In six months the table will hold the team's live collections history, and every total, every stage, and every report they trust will be built on it. Renaming a column is cheap; changing what `amount_owed` means after finance has reported totals built on the old meaning is not. Reconciling and recomputing history without a clean trail is the one change that can make the headline number — the thing the whole product exists to protect — untrustworthy.

That is why the schema holds money as exact decimals, keeps `call_logs` append-only, and drives stage rules from a table rather than code. Those are the decisions that must be settled with the client **now** (PRD **Q4, Q5, Q6, Q8**) before the first real row is loaded. A close second is the Supabase coupling — leaving costs auth, real-time and access-control rewrites — but that is recoverable because the data underneath is standard Postgres and the rules are versioned SQL. The meaning of the numbers is not.
