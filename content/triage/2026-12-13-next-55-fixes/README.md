# Fixes for the next-55 triage, pending Jed's review (Dec 13, 2026)

Drafts of the rewrites and small fixes the Dec 12 triage of the next 55 bank questions called for. Outside `content/batches/` and `content/revisions/`, so the app does not load them. Nothing here is approved; every record is provisional and goes live only after Jed reviews it.

- `math.json`: 10 items (MATH-ALG-028, 029, 030, 032, 104, 106, 109; MATH-APP-001, 005, 007). Each key and wrong-answer path was recomputed by script and passed a separate reviewer (10 pass after one round of two small fixes). MATH-ALG-103 (retire) waits on Jed's decision; MATH-ALG-107 and 108 are in `../2026-12-12-rewrites-pending-jed/`.
- `ela.json`: 15 reading items (ELA-RC-001, 002, 106, 107, 108, 109, 112, 113, 114, 116, 117, 119, 120, 124, 174). ELA-RC-001 and 116 were marked ready but each had one choice that gave away a sibling's answer. All passed a separate reviewer after up to three rounds. Recommend moving ELA-RC-124 to second place in its set.
- `ela-passage-RC-P102.json`: one-sentence fix to paragraph 2 (removes the unsupported claim that 1835 New York was built largely of wood). No question quotes the sentence.

Each explanation ends with a "Tutor tip:" line for the tutor. Pearson items are cited by form and item number only.

## Ready to apply

`ready-to-apply.patch` turns these 25 drafts and the RC-P102 fix into app records. It stacks on `../2026-12-12-rewrites-pending-jed/ready-to-apply.patch` (apply that one first). Both apply cleanly to main as of a22399c, and all 2,040 tests pass with both. Apply only after Jed OKs the items, dropping any he has not OKed, then run the tests and publish. Moving ELA-RC-124 to second place in its set would need the batch file reordered (there is no order field), so it is left for a separate decision.
