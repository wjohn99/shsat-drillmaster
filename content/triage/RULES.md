# Content rules from Jed's triage decisions

Decided by Jed on December 12, 2026, after the triage of the first 50 bank questions. These apply to every rewrite and every new question, on top of `content/AUTHORING.md` and `content/REVIEW.md`.

## Workflow

1. Claude Code writes the rewrite or new question and runs it through independent review and the originality check against the official forms.
2. Rewrites of existing questions: Jed reviews every one. New question batches: Jed spot checks 3 to 5 per batch (decided December 13, 2026); see "Batches and spot checks".
3. Claude Code puts approved items and passed batches into the app, still Provisional. Nothing goes live before Jed's review or spot check.
4. Jed gives final approval in the app (removes the provisional tag).

Nothing goes to John until Jed has reviewed it.

## Pearson reference (no exceptions)

- Every question records an actual Pearson source: the form (A, B, C or D) and the item number, from the NYC SHSAT Fall 2026 Grade 8 Practice Tests.
- Every question's topic must be verified on Forms A to D, with the form and item recorded. A topic that does not appear on any form is not written. See `PEARSON-COVERAGE.md`.
- Every question is labeled close or loose. Close: keeps the Pearson item's structure, with new numbers, a new setting and new wording. Loose: every step is the same, but the presentation differs (how the given information is shown, how the question is framed, or the set of traps). Neither label allows an added, dropped or reversed step. Jed spot checks loose matches hardest.
- Every rewrite must be different enough from its Pearson item to count as original, and still test the same skill.
- No Pearson text goes into this repository. Refer to Pearson items by form and number only.

## Quality

- The explanation, the trap answers and the "what to study next" pointer must be tight.
- Every trap answer is tied to a named student error.
- Multi step math questions carry every skill they use in `tags` (up to three), primary skill first.
- The correct answer must not stand out by length. In a batch, the key is the longest choice no more often than chance (about 1 in 4), and never by more than about 15%. Checked by script before review (added Dec 14, 2026, after the poems batch review found the key was the longest choice in 17 of 23 items).
- Every real-world claim in a passage is checked against live sources by the independent reviewer before the batch passes, not from memory, and the sources go in the batch's factCheck notes (added Dec 16, 2026, after the batch 4 review found two overstated claims).
- Loose or close, every question tests the same specific skill as the Pearson item it cites (for example, "effect of adding a value on the mean and median", not just "statistics"). Loose changes the setting, wording and numbers; close also keeps the structure. The independent reviewer checks the skill match item by item, and a question whose skill is not on the official forms is not written (added Dec 16, 2026, after Jed's spot check found MATH-DAT-203 cited a box plot range and IQR item for a mean and median question).
- Source priority: the Fall 2026 Forms A to D come first, and their TEI items most of all. Next come the recent older official tests (2025-26, 2024-25, 2023-24, 2022-23, 2021-22), then 2017-18 to 2020-21 only when nothing newer tests the skill. Skills that repeat across many official tests (Kenny Tan's item analysis links each Fall 2026 item to its older repeat) get the most questions. A skill counts as "not on the forms" only after all 20 official tests are searched (added Dec 17, 2026, at Jed's direction).
- Reading level and length: every passage matches the official passages of its genre (story passages about grade 9 to 10 and about 800 to 1,000 words; informational about grade 9 to 11). The writer measures each passage against the official ones before review, and the independent reviewer checks it; a passage that falls short does not pass (added Dec 17, 2026, after the story passages RC-P107 to P112 and RC-P501 to P504 measured about grade 5 to 6).
- Full diagnostics and full practice tests lean to the hard side of the official forms: more items at the hard end of what the official tests ask, none easier than the official easy items, and every passage at the top of the official reading range. Each item gets a difficulty rating against the official items, and the independent reviewer checks the mix (added Dec 17, 2026, at Jed's direction).
- Live questions: a version that copies or closely tracks an official item (wording, setup and steps, distinctive numbers, or for ELA the topic and facts) is hidden at once, and so is one whose skill is on none of the 20 official tests. A version whose skill only partly matches its source (it needs a step the source never asks for) stays live but is first in the rewrite queue (added Dec 17, 2026, at Jed's direction).
- Launch gate, Jan 4, 2027: on Jan 3, every live version still marked a partial skill match is hidden, so nothing at launch fails the same-skill rule. The current diagnostic is not the launch diagnostic; diagnostic 1 replaces it, and if diagnostic 1 is not solid by Jan 3 the launch is practice only (added Dec 17, 2026, at Jed's direction).
- Originality is checked by topic, setting, numbers and structure against every official form and the bank, not only by shared wording (added Dec 15, 2026, after a batch 3 item matched an older official item's scenario).

## The five batch rules

1. Never copy a Pearson stem. Change the wording, the setting, the numbers and the wrong answers, but keep every step the same. Same skill wins: do not change a step or the question target to make an item look different (Jed, Dec 17, 2026, replacing the Dec 12 wording "and at least one step or the question target"). Originality comes from the copy check against all 20 tests: no shared setup, distinctive numbers, stem order or wrong-answer pattern.
   Wrong answers come from real misreadings of our own passage or real math errors on our own numbers, never from the cited item's choices turned into new content one for one. Stems are written in our own words; do not reuse an official stem's wording, and do not mirror the source's key position or the key's relative length (added Dec 17, 2026, after the review of the first Diagnostic 1 reading sets found choice-for-choice copies).
2. Keep Pearson's twist. Module 2 questions need more than one step.
3. ELA sentences run 18 to 30 words. In Module 2, the correct sentences contain look alike constructions, so the error can't be found by scanning.
4. Precise language questions mark one phrase, and every option is concrete.
5. Cap any one skill or format per batch, and fill the gaps Pearson tests that the bank lacks: pair of revisions, comma conventions, agreement, dropdowns.

## Batches and spot checks

- Batches of 25. Jed spot checks 3 to 5 of each, including the hardest and strangest. A batch goes live only after it passes.
- If a batch fails his check, the whole batch goes back, not just the questions he saw.
- Anything he rejects becomes a rule applied to the rest of the batch.

## Mix for new questions (about 670; launch goal about 650 to 750 total solid questions, then 75 to 100 a week toward 1,000 by end of January)

- Half ELA, half math: about 340 new ELA and 330 new math.
- ELA is mostly reading comprehension. Follow the content mix targets in `PEARSON-COVERAGE.md` (poems 15%, literary prose 22%, almost no new standalone revising or geometry).
- Half Module 1, half Module 2.
- Two labels only, close and loose, and each item is labeled honestly. There is no target mix: same skill always comes first, so many items will be close (Jed, Dec 17, 2026, replacing the guide of about 70 percent loose).
- Math uses the term TEIs (technology enhanced items), not grid ins. The TEI split is proposed in `PEARSON-COVERAGE.md` for Jed to review.
