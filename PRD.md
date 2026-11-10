# Loan Follow-Up Board — Product Requirements Document

**Status: DRAFT**

> **Read the open questions at the top first.** The build should not start until the questions in this document are answered. Every place where I had to assume something a real client would have told us is marked in the text and collected in the final section.

This document answers one question only: **what are we building, and for whom?** It does not say how. No technology, product or vendor is named or chosen here.

---

## Open questions — read these first

Each question below is a decision only you can make. I have not picked an answer. The detail behind each one is in section 2.

1. Who are "the team"? How many people, and does everyone see and do the same things?
2. Where does loan data come from, and who keeps it current?
3. Is one row a loan or a borrower? Can one borrower hold more than one loan?
4. What date does "days behind" count from, and are those calendar or working days?
5. What does "amount owed" include, in which currency, and how are part-payments treated?
6. What are the stages, in order, and what is allowed to move a loan between them?
7. Which outcomes can a caller log, and does every outcome move the stage?
8. What does "settled" mean here: fully repaid, settled for less, written off, or all three?
9. When a loan settles, does it leave the page, move to a closed view, or stay with a marker? Can a settlement be undone?
10. What exactly makes a loan "quiet": 7 calendar days, 7 working days, since the last attempt or the last real conversation? What about loans nobody has ever called?
11. Do quiet loans also stay in the main list, or appear only in the strip at the top?
12. What order should the main list be in? The idea does not say.
13. Does a "call" mean any attempt, or only a conversation? Do no-answers and voicemails count?
14. Whose clock decides "a week" — which timezone — and is it calendar or business days?
15. How many loans will the page hold at once, and must the whole book always fit on one page?
16. Who may correct or delete a logged note or outcome, and must every change be traceable?
17. What borrower details must appear so a caller can act (name, reference, phone number)?
18. Is this internal only, or will borrowers ever see it?
19. What rules or agreements govern storing what a borrower said?
20. Does "the total" include every chasing loan — including quiet ones and loans with a broken promise?
21. What should happen when a promised date passes and nothing arrives?
22. Does anyone need to be alerted when a loan goes quiet, or is the strip the only signal?
23. What device will callers use when they log an outcome?
24. What must be reportable or handed over, to whom, and how often?

---

## 1. What was said, and what it means for the build

Your idea, quoted in pieces. Each piece is translated into what it actually implies for the build, and where that translation rests on an assumption, it is marked.

### "Loan follow-up board"

This is an internal working board for a team that chases loans. It is not a borrower-facing product and it is not a record of the original loan agreement. It is the place the team looks to decide who to call and what happened last.

**What it costs:** the board only works if it is trusted to be complete and current. A follow-up board that is missing rows, or is a day stale, is worse than the list the team keeps from memory today, because it looks authoritative while being wrong.

**[A1]** The users are a small collections or follow-up team at a lender, not the borrowers themselves.

### "One page"

A single screen, no navigation to learn, nothing hidden behind tabs. The team opens it and sees the book.

**What it costs:** "one page" is a promise about completeness, not just about layout. If the book does not fit, either the page becomes a scrolling list (which can still be one page) or rows are filtered out (which breaks "every loan"). The design must decide how a large book is handled without hiding loans.

**[A15]** The expected book fits on one page for the team size we are building for.

### "every loan the team is chasing"

The scope is the active chasing book: loans that still need action. Not settled loans, not written-off history, not prospective borrowers. "Every" means no row may be silently filtered out.

**What it costs:** completeness requires a reliable source and a reconciliation. Someone must be able to answer "is every loan we are chasing actually on here?" That is an operating requirement, not a nicety.

**[A2]** Loan records are loaded and then maintained by the team; the board is not the origin of the loan.

### "with the days behind"

Each row carries how far past due the loan is, calculated from a reference date, not typed by hand each time.

**What it costs:** a single, agreed definition of "behind" and a single reference date. Two people must not be able to see two different day counts for the same loan. Part-payments and multiple instalments complicate this immediately.

**[A4]** Days behind means calendar days past the contractual due date, recalculated daily.

### "the amount owed"

Each row carries the outstanding balance for that loan, in the team's currency.

**What it costs:** the definition of the amount matters more than its display. Principal only, or principal plus interest and fees? If a borrower pays part of it, does the row change? If the amount is wrong, the headline total is wrong, and the whole board loses trust.

**[A5]** Amount owed is the remaining principal outstanding, in a single currency.

### "who called last and what was said"

Every row shows the last person who made contact and a record of what the borrower said. This implies named users and a saved note per interaction, not just a status.

**What it costs:** named users (so "who" is real), a timestamp per log, and a note history that survives the next call. It also means storing borrower statements, which carries privacy and conduct obligations.

**[A16]** Each member of the team has their own identity on the board.
**[A19]** Notes are visible to the whole team and are not shared outside it.
**[A17]** A borrower name, a loan reference and a phone number are shown so a caller can act.

### "Across the top sits the total money still to be collected"

One number, always visible, equal to the money still owed across the active book.

**What it costs:** the total must be defined exactly and computed from the rows, not entered separately. It must reconcile to the book and to finance's understanding of it. A total nobody can reproduce is a total nobody trusts.

**[A20]** The total is the sum of all active, unsettled loans, including quiet loans and loans with a broken promise.

### "and it drops the moment a caller logs that a loan is settled"

Settlement removes that loan's amount from the headline total immediately, at the point of logging.

**What it costs:** the total cannot be a nightly figure. It must reflect a settlement as soon as it is logged. It also forces a firm definition of "settled" and a decision on whether a settlement can be reversed.

**[A8]** Settled means fully repaid; a partial payment does not settle a loan.
**[A9]** A settled loan leaves the active page.

### "Logging an outcome moves the row to its next stage"

Each logged outcome advances the loan along a defined set of stages. The board is a pipeline as well as a list.

**What it costs:** the stages must be written down and agreed, with the rules for moving between them. Without that, "next stage" is undefined and two callers will move the same loan two different ways. Some outcomes may legitimately not advance a loan, which the idea does not address.

**[A6]** Stages resemble: to call → contacted → promised → settled.
**[A7]** Outcomes logged are: no answer, spoke with no promise, promise to pay (with a date), settled.

### "and the totals change at once"

The headline total and any other figures update immediately for everyone looking at the board, not just the caller who logged.

**What it costs:** "at once" is a hard requirement about shared consistency. Two people must not see different totals, and a settlement must not sit invisible to the rest of the team. This is one of the more demanding parts of the build.

### "A loan nobody has called in a week sits on its own strip at the top"

A separate, prominent area above the main list holds loans with no recent call. It is a second queue, not a filter the user has to remember to apply.

**What it costs:** an exact rule for "a week", an exact definition of "called", and a decision on whether quiet loans also remain in the main list. The strip is the board's conscience; if its rule is fuzzy, it fails at its only job.

**[A10]** Quiet means no call attempt logged for 7 calendar days; never-called loans count as quiet.
**[A11]** Quiet loans appear in the strip and are removed from the main list.
**[A14]** "A week" means 7 calendar days, judged in the lender's business timezone.
**[A13]** A call means a logged attempt, including a no-answer.

### "so the quiet ones do not get forgotten"

This is the purpose of the whole board, stated plainly. The product exists to make neglect visible.

**What it costs:** this is the measure everything else serves. The board should be judged on whether loans stop going quiet, not on how many rows it can display.

---

## 2. Check these first — the gaps and the open questions

The idea is strong and specific about the shape of the board. It is quiet on the rules that make that shape work. Below is what it does not say, grouped, with the decision you have to make. I have not chosen for you.

### The people and their access

**Q1.** Who exactly is "the team"? Team size is unknown. You wrote "who called last", which implies more than one named caller, but not how many, whether a lead sees more than a caller, or whether anyone can edit anyone else's log. This decides the whole access model.

**Q16.** Who may correct or delete a logged note or outcome? A wrong "settled" that cannot be undone is a serious problem. Traceability of changes is not mentioned.

**Q23.** What device do callers use? If outcomes are logged on a phone right after a call, the page must work at phone width. If only at a desk, the constraint is lighter.

### The loan data itself

**Q2.** Where does the loan list come from? Typed in, loaded once from a file, or kept in step with another system? "every loan the team is chasing" is only true if the source is complete and current, and someone owns that.

**Q3.** Is one row one loan or one borrower? A borrower with two loans is a real case and changes both the row design and the total.

**Q4.** What date do "days behind" count from, and are they calendar or working days? What happens with part-payments or missed instalments?

**Q5.** What does "amount owed" include — principal, interest, fees — and in what currency? Are there ever multiple currencies?

**Q17.** What borrower details must be visible so a caller can act? The idea implies a name and history but does not mention a phone number or reference, without which a caller cannot actually call.

### The stages and outcomes

**Q6.** What are the stages, in order, and what may move a loan between them? "next stage" cannot be built until this list exists.

**Q7.** Which outcomes can a caller log, and does every outcome move the stage? For example, a no-answer might keep a loan where it is while still counting as a call.

**Q21.** What happens when a promised date passes and nothing arrives? The idea has promises implied by "what was said" but never says how a broken promise is treated.

**Q8.** What does "settled" mean — fully repaid, settled for less than owed, written off, or all three? Each has a different effect on the total.

**Q9.** When a loan settles, does it leave the page entirely, move to a closed view, or stay with a marker? Can it be undone? "every loan the team is chasing" suggests it leaves, but a closed view may be wanted for reference.

### The quiet rule

**Q10.** What exactly makes a loan quiet: 7 calendar days or 7 working days; since the last attempt or the last real conversation? Do loans nobody has ever called count as quiet from day one?

**Q11.** Do quiet loans also stay in the main list, or appear only in the strip? Either is defensible; they behave very differently.

**Q13.** Does a "call" mean any attempt, or only a conversation? If a no-answer does not count, a loan can show as quiet despite being tried daily.

**Q14.** Whose clock decides "a week", and does a weekend count? A team working Mon–Fri will see a different seven days than a team working every day.

**Q22.** Does anyone need to be alerted when a loan goes quiet, or is the strip the only signal? The idea says the strip exists so loans are not forgotten, but not whether anything pushes a reminder.

### The totals and the page

**Q12.** What order should the main list be in? The idea gives no ordering. Largest owed, most days behind, or longest since contact are all reasonable and lead to different daily behaviour.

**Q15.** How many loans will be on the page at once, now and in a year? "One page" holds a few dozen comfortably and a few thousand only with a different treatment.

**Q20.** Does the total include quiet loans and loans with a broken promise? I have assumed yes, because they are still owed, but this is your call.

### Trust, privacy and reporting

**Q18.** Is this internal only, or will borrowers ever see it? This changes how notes are written and stored.

**Q19.** What rules or agreements govern storing what a borrower said? Lending is regulated; the note field is where conduct and privacy risk live.

**Q24.** What must be reportable or handed over, to whom, and how often? The idea has a live total but says nothing about history, management reporting or audit.

---

## 3. Who this is for

The idea names one audience: "the team". In practice that breaks into a few people with different jobs on the same board. These are the humans, not the roles on an org chart.

**[A1]** Assumes a small team of roughly two to eight callers plus a lead.

### The caller (primary user)

The person who spends the day on the phone. They open the board between calls.
- **Job:** "When I finish a call, I want to log what happened in under a minute, so I can move to the next borrower without losing the thread."
- **Job:** "When I open the board, I want to know who to call next and what was said last time, so I never call blind or repeat myself."
- **Job:** "When a loan has gone quiet on my watch, I want it in front of me, so I do not miss it."

### The team lead / collections manager

Owns the book and the number.
- **Job:** "When I look at the board, I want one total I can trust and a clear view of what has gone quiet, so I can direct the team's day."
- **Job:** "When a caller logs an outcome, I want to see who did what and when, so I can coach and correct."
- **Job:** "When money is settled, I want the total to move immediately, so I am not working from yesterday's figure."

### The owner / finance lead

Reads the total, not the rows.
- **Job:** "When I ask what is still to be collected, I want one number that reconciles to the book, so I can plan cash and report."
- **Job:** "When the number moves, I want to know why, so I can tell collection performance from data error."

**[A24]** In the first version this person reads the number only; no separate reporting is included.

### The person who keeps the list right

Likely the lead, wearing a second hat.
- **Job:** "When a loan is added, closed or corrected, I want the board to stay complete and current, so the team can trust it."

---

## 4. Scope, locked

What is in the first version, stated in plain terms.

1. **One board page** showing the team's active chasing loans.
2. **One row per loan** showing at least: borrower, loan reference, days behind, amount owed, last caller, last note, last contact date.
3. **A call log per loan:** who called, when, what was said, and the outcome chosen.
4. **Stage movement on logging:** each logged outcome moves the loan to its next stage according to an agreed rule set.
5. **A headline total** of money still to be collected, always visible across the top.
6. **Immediate recalculation:** when a loan is logged as settled, the total drops at once and the loan leaves the active board.
7. **Shared consistency:** everyone looking at the board sees the same figures, updated together.
8. **A quiet strip** at the top listing loans with no call in seven days.
9. **Named users:** each log carries the identity of the person who made it.
10. **Note history:** what was said is kept per loan, newest first, with the caller and time.
11. **Agreed definitions** for days behind, amount owed, stages and settled, supplied by you and used consistently across the board.
12. **Phone-width usability** so a caller can log after a call away from a desk.

Items 11 and 12 rest on assumptions **[A4]**, **[A5]**, **[A6]**, **[A8]**, **[A22]** and are answers you still need to confirm.

---

## 5. Not building, and why

This section is as important as the one above. Each exclusion has a reason you can read back to the client.

| Not building | Why |
|---|---|
| A borrower-facing page or payment collection | The idea is an internal board. Nothing in it describes a borrower doing anything. |
| Sending reminders or messages to borrowers | Not mentioned. The board tells the team who to chase; it does not chase for them. |
| An automatic dialler or call scheduling | Not mentioned. Humans make the calls. |
| Loan origination, underwriting or approval | This is follow-up only. The loan already exists before it reaches the board. |
| A full accounting ledger or reconciliation engine | The board shows amounts owed and a total. It is not the book of record, and treating it as one would make it something else. |
| Interest and fee calculation | Unless you say "amount owed" includes them **Q5**, the board displays the balance it is given rather than calculating it. |
| Reporting suite, charts or management analytics | Not mentioned. The live total and the board are the reporting in v1. |
| Alerts and escalations beyond the quiet strip | The idea makes the strip the signal **Q22**. I have not added notifications. |
| Multi-currency handling | Assumes one currency **A5** until you say otherwise. |
| A separate phone app | Not mentioned **Q23**. A board that works at phone width is the v1 answer. |
| Advanced role permissions | Depends on **Q1** and **Q16**. v1 assumes named users and light correction rules. |
| Automated loading from another system | Depends on **Q2**. For v1 the list is loaded and then maintained by the team. |
| Call recording or transcription | "what was said" is assumed to mean a typed note **A19**. |
| A compliance or audit workflow | The board stores notes, but it is not a compliance system. Legal sign-off is an open dependency **Q19**. |
| Browsing closed or settled loans | Settled loans leave the active page **A9**. A closed view is phase 2 **Q9**. |
| Offline working | Not mentioned. The board assumes the team is connected. |
| Anything the client did not describe | This is the whole point of a locked scope. |

---

## 6. Phasing

**Phase 1 — the board that earns trust.**
Ship the one page, the rows, the call log, stage movement, the live total, the quiet strip, named users and note history. This is the whole idea, working, on real loans. Nothing here is optional, because each piece is named in your line.

**[A21]** Phase 1 accepts one gap: a promised date that passes does not move a loan on its own. It shows as overdue until a caller logs the next outcome. This keeps the board honest; automatic stage moves can lie.

**Phase 2 — the things the idea implies but does not ask for.**
- A closed-loan view, if **Q9** says settled loans should be findable.
- Promised-date handling and broken-promise treatment, once **Q21** is answered.
- Alerting for quiet loans, if **Q22** says the strip is not enough.
- Reporting and hand-over, once **Q24** is answered.
- A more complete access model, once **Q1** and **Q16** are answered.

**Phase 3 — only if the book outgrows one page.**
If **Q15** shows the book will not fit comfortably, revisit how the page handles volume. This is a change to be earned by the answer, not built in advance.

---

## 7. Success metrics

Numbers that show the board is doing its one job: making sure no loan is forgotten and the total can be trusted. Targets are candidates until a baseline exists.

| Metric | Definition | Candidate target |
|---|---|---|
| **Completeness** | Active loans on the board ÷ active loans known to the team | 100%, checked weekly |
| **Contact coverage** | Share of active loans with a logged outcome in the last 7 days | 90% or more **[A, baseline needed]** |
| **Quiet backlog** | Count of loans on the quiet strip | Falling trend; 5% or less of the active book by week 8 **[A, baseline needed]** |
| **Time to log** | Median seconds from opening the log to saving an outcome | 60 seconds or less **[A]** |
| **Attribution** | Share of logged outcomes that carry a named caller and a timestamp | 100% |
| **Total integrity** | Displayed total minus sum of active loan balances | Zero, on every check |
| **Settlement freshness** | Time between logging a settlement and the total changing | Immediate |
| **Recovery** | Money settled per week, where a baseline exists | To be set once **Q8** and **Q24** are answered |
| **Trust in the number** | Share of days the lead reads the total without cross-checking elsewhere | 90% or more, observed after 30 days **[A]** |

---

## 8. Open dependencies

What I am waiting on from someone else before or during the build.

| # | Dependency | From whom | Blocks |
|---|---|---|---|
| D1 | The stage list and the allowed moves between stages | You (**Q6**) | Stage movement, the core of the board |
| D2 | The outcome list and which outcomes advance a stage | You (**Q7**) | The call log |
| D3 | The loan data, or a realistic sample of it, plus who maintains it | You (**Q2**) | The board's completeness |
| D4 | Agreed definitions of days behind, amount owed and settled | You (**Q4**, **Q5**, **Q8**) | Rows and the headline total |
| D5 | The team roster and who may correct whose logs | You (**Q1**, **Q16**) | Access and attribution |
| D6 | Volume now and expected in a year | You (**Q15**) | The one-page promise |
| D7 | Business timezone and working calendar | You (**Q14**) | The quiet rule |
| D8 | Legal or privacy sign-off on storing borrower statements | You or your adviser (**Q19**) | The note field |
| D9 | Baseline figures for the success metrics | You | Section 7 targets |
| D10 | Reporting and hand-over needs | Finance or audit (**Q24**) | Phase 2 |
| D11 | One named person who owns the answers above | You | Everything |

---

## Assumptions

Every place where I had to assume something a real client would have told us, collected here with the question it belongs to. These are not decisions; they are the defaults I used so the document could be complete.

- **A1** — "The team" is a small collections or follow-up team of roughly two to eight callers plus a lead, working for a lender. *(Q1, Q3)*
- **A2** — Loan records are loaded once and then maintained by the team; the board is not the origin of the loan. *(Q2)*
- **A3** — One row represents one loan. *(Q3)*
- **A4** — "Days behind" means calendar days past the contractual due date, recalculated daily. *(Q4)*
- **A5** — "Amount owed" is the remaining principal outstanding, in a single currency. *(Q5)*
- **A6** — Stages resemble: to call → contacted → promised → settled. *(Q6)*
- **A7** — Outcomes logged are: no answer, spoke with no promise, promise to pay with a date, settled. *(Q7)*
- **A8** — "Settled" means fully repaid; a partial payment does not settle a loan. *(Q8)*
- **A9** — A settled loan leaves the active page. *(Q9)*
- **A10** — "Quiet" means no call attempt logged for 7 calendar days; never-called loans count as quiet. *(Q10)*
- **A11** — Quiet loans appear in the top strip and are removed from the main list. *(Q11)*
- **A12** — The main list is ordered longest-quiet first, then most days behind. The idea gives no order. *(Q12)*
- **A13** — A "call" means a logged attempt, including a no-answer. *(Q13)*
- **A14** — "A week" means 7 calendar days, judged in the lender's business timezone. *(Q14)*
- **A15** — The active book fits on one page for the team size we are building for. *(Q15)*
- **A16** — Every team member has their own identity on the board, and their logs carry it. *(Q1, Q16)*
- **A17** — A borrower name, loan reference and phone number are shown so a caller can act. *(Q17)*
- **A18** — The board is internal only and never shown to borrowers. *(Q18)*
- **A19** — "What was said" is a typed note, visible to the whole team and not shared outside it. *(Q19)*
- **A20** — The total is the sum of all active, unsettled loans, including quiet loans and loans with a broken promise. *(Q20)*
- **A21** — A passed promised date does not move a loan automatically in v1; it shows as overdue. *(Q21)*
- **A22** — Callers log on a phone as often as at a desk, so the page must work at phone width. *(Q23)*
- **A23** — No alerting beyond the quiet strip in v1. *(Q22)*
- **A24** — No reporting or hand-over in v1; the owner reads the live total only. *(Q24)*
