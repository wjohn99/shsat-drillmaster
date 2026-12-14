# Originality rewrites, pending Jed's review (Dec 14, 2026)

**Status: drafts only. Nothing here is live.** This folder is outside `content/batches/` and `content/revisions/`, so the app does not load it. Every record is provisional and waits for a separate independent review and then Jed's review (see `../RULES.md`).

## What

15 math rewrites of existing questions that an originality check found too close to official SHSAT items (same setting, same structure, or shared choices):

- `bank.json` (track `bank`): MATH-ALG-016, APP-020, APP-019, ALG-025, APP-015, GEO-021, APP-018, APP-025, APP-016, ALG-024. All version 2.
- `diagnostic.json` (track `diagnostic`): MATH-ALG-016, ALG-024, APP-001, ALG-014 (version 3) and NUM-002 (version 2).

MATH-ALG-024 (bank) replaces the Dec 12 draft in `../2026-12-12-rewrites-pending-jed/math.json`, which only changed the transfer from 8 to 6. Drop that draft if this one is approved.

The diagnostic drafts keep their slot's skill tag and module, because they feed the diagnostic report. APP-001, NUM-002 and ALG-014 follow the same fix as their pending bank drafts but use a different setting, numbers and key, since a student may see both. ALG-016 and ALG-024 differ from the bank rewrites in this folder.

## Why

Each record's `revisionNotes` names the official item it was too close to (form and item number only) and what changed. `originalityNote` says how the new item differs. `pearsonSource` cites a Fall 2026 Forms A to D item with the same skill, labeled `loose`.

## Checks done

- Every key and every wrong-answer path was recomputed by script with exact fractions.
- Every trap is tied to a named student error, and each explanation ends with a "Tutor tip:" line.
- Originality: no run of 6 or more words is shared with the official forms (Fall 2026 A to D and the 2017 to 2026 released forms) beyond generic phrasing, and no new setting matches the flagged item.
- Changed choices have new IDs (`<id>-v<version>-<letter>`).
- `independentReview` is left empty for the separate reviewer.

## To apply after approval

Add each approved record to `content/revisions/bank/math.json` or `content/revisions/diagnostic/math.json` with an `auditFindings` key (as the Dec 12 and Dec 13 patches did), drop the draft-only fields (`action`, `changeSummary`) if the tests require it, and run the test suite.
