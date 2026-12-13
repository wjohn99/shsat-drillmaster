# Rewrites pending Jed's review (Dec 12, 2026)

18 drafts: 10 math and 5 ELA revising from Jed's Dec 12 list, and 3 topic rewrites (MATH-ALG-107, MATH-ALG-108, MATH-GEO-003).

These are drafts, not live content. This folder is outside `content/batches/` and `content/revisions/`, so the app does not load it.

Each draft passed independent review, and the review is recorded on the item. Jed reviews every item before anything goes to John (see `../RULES.md`). Once Jed approves an item, it moves into the revision overlay and stays Provisional until he approves it in the app.

Each explanation ends with a "Tutor tip:" line written for the tutor: which mistake each wrong answer comes from and what to practice. The skill names were removed on Dec 13 (Jed) because the app shows the skill from the tags, so the two can never disagree. Pearson items are cited by form and item number only.

## Ready to apply (Dec 13)

`ready-to-apply.patch` turns all 18 drafts into app records: version 2 overlay entries (version 3 for MATH-ALG-002 and ELA-REB-003/004/005, which already had a version 2), new choice IDs for changed choices, a Dec 9 triage audit set (`content/audit/2026-12-09-triage/`), and MATH-APP-117 as a new batch (`content/batches/2026-12-13-pilots/`). It applies cleanly to main as of a22399c and the full test suite passes with it. Apply it only for the items Jed has OKed (`git apply`, then drop records he has not OKed), then run the tests and publish. Nothing in it is approved; every record stays provisional.
