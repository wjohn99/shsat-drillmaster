# Content quality log

One row per batch. "Reviewer issues" are problems the independent reviewer found and fixed before
the batch shipped; "Escaped" are problems found after shipping (spot check, tutors, audits). The goal
is a falling escape rate.

| Batch | Items | Independent review | Reviewer issues | Spot check (3 items) | Escaped | Notes |
|---|---|---|---|---|---|---|
| 2026-10-11 (all ten batches) | 320 | No (self-review only) | n/a | No | ~76 audit findings on items written or revised that day (no wrong math keys; 5 ELA scoring defects; ~30 scope/style calls; the rest explanation wording) | Fixed 2026-10-17. See `content/audit/2026-10-17/IMPLEMENTATION-REPORT.md`. Led to `PIPELINE.md` and `REVIEW.md`. |
| 2026-10-12-published-unapproved | 14 | No | n/a | No | Counted in the audit totals | Fixed 2026-10-17. |
| 2026-12-20-math-pilot-repeats | 25 | Yes (3 rounds, independent-reviewer-pilot-1; Dec 18 near-twin fix of 11 items, 2 rounds, independent-reviewer-pilot-dec18) | 36 (4 same-skill fails, 7 near-twins of the source, labels, wording; Dec 18: 6 more, 4 source values or traps reintroduced and 2 inaccurate originality notes) | Pending: Claude chat sample, then Jed | n/a | Pilot of the Dec 17 rules: every step matches the cited Fall 2026 source, twin check against all 20 tests. Not live. |
| 2026-12-21-diagnostic1-ela-sets-1-2 | 14 | Yes (3 rounds, independent-reviewer-d1-ela-1) | 23 (11 items mirrored official stems or wrong answers; E1 reading level 9.4 raised to 11.0; 2 fact fixes) | Pending: Claude chat sample, then Jed | n/a | Diagnostic 1 sets E1 (informational, 906 words, FK 11.0) and E2 (story, 926 words, FK 9.8). Not live. Led to the RULES.md wrong-answer rule. |
| 2026-12-22-diagnostic1-ela-sets-3-4 | 13 | Yes (3 rounds, independent-reviewer-d1-ela-34) | 12 (4 passage fact hedges; 624 stem reused a source phrase; 625 stem gave away the inference; 621 added an ordering step, fixed with new app zone groups; 4 explanation or choice wording fixes) | Pending: Claude chat sample, then Jed | n/a | Diagnostic 1 sets E3 (Whitman, "Ashes of Soldiers", public domain, 380 words) and E4 (original informational on Dejima, 891 words, FK 11.2). Not live. |
| 2026-12-24-diagnostic1-math-51-75 | 25 | Yes (2 rounds, independent-reviewer-d1-math-5175) | 16 (8 near-twins of official or bank wording; 559 dropped the negative-position step; 565 gave the gallon conversion and rounding early hit the key; 551 key longest; 556 open neither group; 2 difficulty ratings) | Pending: Jed spot check | n/a | Diagnostic 1 math slots 51 to 75. 555 and 559 raised to very hard on the reviewer's advice so the batch keeps the slot list's 6 medium, 14 hard, 5 very hard. Not live. |
