# Implementation Plan — Loan Follow-Up Board

**Status: DRAFT**
This is the third of three documents. It follows `PRD.md` (what and for whom) and `TECH-STACK.md` (with what and why). It answers one question: **in what order, and what is demonstrable at each step?**

## The rule this plan obeys

**Every step ends in something you can open on a phone and look at.** Not "the schema is migrated"; a screen. If a step cannot end that way, it is split or moved.

Two rules sit underneath it:

- **Built is not done until tested.** Every step lists its test. The test is run, its real output is pasted into `WORKLOG.md`, and only then is the step marked complete.
- **Order for early failure.** The cheapest mistake to fix is the one found in step one. So hosting, layout, the data model and the core write all come before anything is built on top of them.

**Defaults I will build against.** The PRD has open questions. Tonight's build uses the documented defaults below. If you answer differently, the step named here changes first.

| Question | Default I will build | If you answer differently |
|---|---|---|
| Q4 days behind | Calendar days past `due_date` | Step 2 schema only; no UI change |
| Q5 amount owed | Remaining principal, single currency | Step 2 seed and total semantics; recheck history |
| Q6/Q7 stages and outcomes | to call → contacted → promised → settled; outcomes: no answer, spoke, promise, settled | Step 2 seed + step 8 rules; the rest holds |
| Q8 settled | Fully repaid; leaves the active board | Step 5 behaviour |
| Q10 quiet | No logged attempt for 7 calendar days; never-called counts | Step 6 rule, one view |
| Q13 call | Any logged attempt, including no-answer | Step 4 form |

---

## The steps

### Step 1 — The board shell, deployed and on a phone (45 min)

**Build:** The Vite + React + TypeScript project, Tailwind and the design tokens, and a static board screen with the final layout: header, headline total, quiet strip, main list, and rows carrying borrower, days behind, amount owed, last caller and last note. Seeded with hardcoded sample data. Deploy to Cloudflare Pages.

**On your phone at the end:** A real URL that opens a real board, at 375 px, with the total across the top, a quiet strip, and rows below. You can pinch and scroll and judge the shape of the product before a single table exists.

**Test before done:** Open the deployed URL at 375 px and at 1440 px. Check no horizontal scroll, total visible above the fold, each row legible, tap targets ≥ 44 px. Take `shot-375.png` and `shot-1440.png`.

**Mistake this catches:** hosting, domain, build settings, and whether the board's information density actually works on a phone. Fixing these now costs nothing; fixing them after the data layer exists costs a rebuild of the screen.

---

### Step 2 — Real schema, seed data, and the real total (90 min)

**Build:** The single Supabase project. Tables `profiles`, `loans`, `call_logs`, `stage_transitions`; enums for stage and outcome; the `board_loans` and `board_summary` views; Row-Level Security; and a seed of ~12 realistic loans including quiet, promised and settled examples. Point the board at the views.

**On your phone at the end:** The same board, now showing real rows from the database and a total computed by SQL — not typed into the page.

**Test before done:** Run the summary query and the board query; paste both. Assert that `board_summary.total_outstanding` equals the SQL sum of active `loans.amount_owed`, and that every active loan appears exactly once. Count the seeded quiet loans and compare with the strip's count.

**Mistake this catches:** the expensive one. If "amount owed", "days behind", "settled" or the row shape is wrong, it is wrong now, against 12 rows, not in six months against a live book. This is why it is step two.

---

### Step 3 — Sign-in and named identity (60 min)

**Build:** Supabase Auth with email + password, public sign-up disabled, an invite-only user list. A sign-in screen, a signed-in shell showing the current user's name, and sign-out. Roles in `profiles` (caller, lead) and RLS that requires a signed-in user.

**On your phone at the end:** You open the URL, are asked to sign in, sign in, and see the board with your name in the corner. Signing out returns you to the sign-in screen.

**Test before done:** Try the board URL while signed out — it must not show data. Sign in as two different seeded users and confirm each name appears and each can read the board. Confirm the service key is not in the browser bundle (search the built files).

**Mistake this catches:** an open board or an unattributable log. "Who called last" is a PRD requirement; if identity is bolted on after logging exists, the first logs have no author.

---

### Step 4 — Log an outcome, move the stage, keep the note (90 min)

**Build:** The `log_outcome` Postgres function (validates, inserts an append-only `call_logs` row, computes the next stage from `stage_transitions`, updates `loans.last_contact_at`, `last_caller_id` and `stage`, all in one transaction). The log form: outcome, note, promised date where relevant. The row's note history. Rejections with clear reasons.

**On your phone at the end:** Tap a loan, fill the form, save. The row moves to its next stage, the note appears under the loan with your name and the time, and the row leaves the quiet strip if it was there.

**Test before done:** Log one valid outcome and paste the resulting `call_logs` row and the changed `loans` row. Then attempt: an empty note, a missing outcome, and a log against a settled loan — each must be rejected with a readable reason and must write **nothing**. Verify with a row count before and after each rejection.

**Mistake this catches:** a log that succeeds without moving the stage, or a note that saves without an author. The atomic function is the point; the test must prove the two changes happened together, not that an API call returned 200.

---

### Step 5 — Settlement drops the total at once (45 min)

**Build:** The settled path through `log_outcome`: set `settled_at`, move the stage, return the new total in the response. Update the board's total from the response and refetch the summary. Settled loans leave `board_loans`.

**On your phone at the end:** With a before-total visible, log a settlement. The loan disappears and the headline total drops on the same screen, without a refresh.

**Test before done:** Record the total, settle a known loan, and paste the new total. Assert: the loan is gone from `board_loans`; the new total equals the old total minus that loan's amount; and the settled row still exists in `loans` with `settled_at` set (it left the board, not the database).

**Mistake this catches:** a total that is cached, stale, or computed in the browser. This is the number the product exists to protect; its test is the most important in the plan.

---

### Step 6 — The quiet strip goes live (45 min)

**Build:** The quiet rule in `board_loans` from `last_contact_at`: null or older than 7 days. A quiet loan appears in the top strip and not in the main list. Logging a call removes it from the strip and returns it to the main list.

**On your phone at the end:** A never-called loan and a loan last called eight days ago sit in the top strip. Log a call on one; it drops out of the strip and rejoins the main list. A loan called yesterday never enters the strip.

**Test before done:** Create three fixtures: called today, called 8 days ago, never called. Paste the query showing which land in the strip. Assert the 7-day boundary (a loan at exactly 7 days is quiet; at 6 days it is not) and that strip and main list never contain the same loan.

**Mistake this catches:** "the quiet ones do not get forgotten" failing silently. A fuzzy quiet rule is the one failure mode that makes the board pointless, and it is cheap to test now.

---

### Step 7 — The change reaches the other phones (45 min)

**Build:** Supabase Realtime subscription on `loans`. On an event, debounce and refetch `board_summary` and `board_loans`. The caller's own screen already updated from the function response in steps 4–5; this step covers everyone else.

**On your phone at the end:** Two screens open — your phone and a second browser profile. Settle a loan on one; the other's total changes and the row leaves, without a refresh. Log a call on one; the quiet strip updates on the other.

**Test before done:** With both sessions visible, make a change and paste the before/after totals from both. Assert no duplicate refetch storm (check the network log), and that a settled loan does not reappear due to a stale response.

**Mistake this catches:** "at once" being true only for the person who acted. If real-time is left to the end, this is where a design problem shows up late.

---

### Step 8 — Rules, rejections, and corrections (60 min)

**Build:** The `stage_transitions` table populated as data and enforced by `log_outcome`. A correction path that appends a new note rather than editing history. Lead-only rights for loan metadata. Clear, human-readable rejection messages surfaced in the form.

**On your phone at the end:** Attempt an outcome that is not allowed from the loan's current stage and see a plain reason instead of a silent failure. As a lead, add a correction note; it appears as a new entry with your name and leaves the original intact.

**Test before done:** For every row in `stage_transitions`, one allowed path and one disallowed path. Paste one allowed and one rejected result. Assert the rejected attempt wrote no `call_logs` row. Assert corrections increase the history length by one and change no prior row.

**Mistake this catches:** a board that accepts anything and therefore means nothing. This is AGENTS.md §3 at the data layer: the test must prove bad data is refused, not merely handled.

---

### Step 9 — Phone QA, empty and error states, brand (60 min)

**Build:** Empty states (no loans, no notes, loading, failed fetch), the 375 px pass with tap targets and one-column layout, spacing, the brand direction from the design guidance, and a final visual check at 1440 px. Remove sample-only remnants.

**On your phone at the end:** The finished board: bold, legible, one column, nothing cut off, buttons reachable, and honest states when something is loading or empty.

**Test before done:** Screenshot at 375 px and 1440 px. Walk every state: empty board, empty history, a failed request, a slow request. Confirm no horizontal scroll, every button ≥ 44 px, and that a missing picture or empty field does not break the layout.

**Mistake this catches:** a board that looks finished but breaks the first time the network or the data is not what the happy path expected.

---

### Step 10 — Backups and launch (45 min)

**Build:** Supabase Pro (daily backups, no pause) **or**, if staying Free, a scheduled nightly logical dump to object storage. Set the real production URL, load the client's real book (or a sanitized copy), and run the launch smoke test. Record secrets handling and confirm nothing sensitive is in the browser bundle.

**On your phone at the end:** The production URL, opened on your phone, showing the real book and a total you can reconcile.

**Test before done:** Restore the backup into a scratch local database and paste the row counts and the total from the restored copy. Confirm they match production. This is the one test people skip; skipping it means "we have backups" is a claim, not a fact.

**Mistake this catches:** launching a financial system with no proven restore path.

---

## Phase exit criteria

Tick all of these; a feeling is not a criterion.

- [ ] The deployed URL opens on a 375 px phone with no horizontal scroll.
- [ ] Signing out hides the board; signing in shows it with the user's name.
- [ ] The board lists every active loan with borrower, days behind, amount owed, last caller and last note.
- [ ] `board_summary.total_outstanding` equals the SQL sum of active `loans.amount_owed`, checked and pasted.
- [ ] Logging a valid outcome moves the stage, records the caller, and adds a history entry — proven in one test.
- [ ] Settling a loan removes it from the board and lowers the total by exactly that amount, proven before/after.
- [ ] A never-called loan and a loan 8 days quiet appear in the strip; logging a call removes it; a loan at exactly 7 days is quiet.
- [ ] A second live session sees a settlement and a quiet-strip change without a refresh.
- [ ] Empty note, invalid stage, negative amount, and re-logging a settled loan are each rejected with a reason and write nothing.
- [ ] 375 px and 1440 px screenshots exist; tap targets are ≥ 44 px; nothing is cut off.
- [ ] A backup restore has been demonstrated with matching counts and total.
- [ ] Every step's test output is in `WORKLOG.md`.

---

## Decisions most expensive to reverse, and where they happen

| Decision | Where in the order | Why it hurts to undo | How it stays cheap |
|---|---|---|---|
| Meaning of amount owed, days behind, settled, currency | Step 2 | Every total and every report is built on it; history cannot be reinterpreted cleanly | One explicit definition, one view, documented in `WORKLOG.md` before real data |
| Data model shape: one row per loan, append-only call logs | Step 2 | Migrating live financial history and audit trail is the worst kind of migration | Standard Postgres, append-only from day one, no edits to history |
| Stage and outcome set and transition rules | Step 2 seed, Step 8 enforcement | Every later feature assumes a stage model | Stored as rows in `stage_transitions`, not hardcoded; changing rules is data entry |
| The quiet rule | Step 2 view, Step 6 UI | It is the product's stated purpose; changing it changes who gets called | One view, one threshold, testable boundary |
| Supabase coupling (auth + RLS + real-time + functions) | Steps 2–3 | Leaving means rewriting identity, access and live updates | Data is plain Postgres; rules live in versioned SQL |
| Real-time mechanism | Step 7 | Moderate: schema trigger plus client channel | Isolated behind one subscription hook |
| Auth method (password now) | Step 3 | Low: users and identities survive a method change | Magic link later is a config + UI change |

The expensive ones are all in steps 2–3, before there is much on top of them to unwind.

---

## What we drop if we run short of time tonight

The line is drawn so that the product still works below it, even if it looks unfinished.

**Must ship (the idea on a phone):** Steps 1–6. A board with real data, named callers, a log that moves stages, a total that drops on settlement, and a live quiet strip. This is the PRD's core, demonstrable end to end.

**Drop first:**
1. **Step 7, cross-user live updates.** The caller's own total still updates instantly from the function response. Others see it on reload. This is a known, stated gap, not a silent one.
2. **Step 8, corrections.** Keep the validation and clear rejections; defer the append-only correction flow and lead-only metadata to phase 2.
3. **Step 9, polish.** Keep the 375 px floor and the error state; defer animation and the full brand pass.
4. **Step 10, custom backup job.** Replace the handmade dump with the $25 Pro switch, which is a config change, not a build.

**Never drop:**
- The tests for settlement, total reconciliation, quiet boundary, and rejected bad input. A demo that looks right and computes wrong is worse than a smaller demo.
- The backup path. If you cannot build it, buy it (Pro). Do not launch without one.
- The phone check at the end of every step. It is the rule this whole plan is ordered around.

**If the night ends after step 4:** you have a real board that lists, totals and logs — the single most valuable slice. Everything after it is refinement of that truth.

---

## Verification standard

"Tested" has one meaning in this plan:

1. **Run it, don't reason about it.** Every claim comes from a command or a screen, and the output is pasted into `WORKLOG.md` as `<what I did> -> <the command> -> <what it printed>`.
2. **The test must fail if the feature is wrong.** A settlement test that only checks for a 200 response proves nothing. It must assert the loan left the board, the total moved by the right amount, and the row still exists with `settled_at` set.
3. **Validation tests prove refusal.** For each rejected input, check the row count is unchanged. A test that asserts bad data is saved is a wrong test.
4. **Every UI step ends with a phone check.** Open at 375 px, take a screenshot, look at it. If it is cramped, cut off, or off colour, fix it before marking the step done.
5. **No step is complete on intent.** If the test output is not pasted, the step is still open.
