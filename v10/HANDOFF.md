# HANDOFF — Gallarzo LLC Rental Receipts

_Last updated: 2026-12-17 · Transfer intent: Continue · Read this first. It replaces prior chat history._

## Purpose
A Google Apps Script attached to the Google Sheet **GALLARZO LLC EXPENSES 2026**. It reads the monthly rent rolls and saves a one-page PDF rent receipt per tenant to Google Drive, plus one combined PDF for printing. The owner, Angel Gallarzo (CEO, Gallarzo LLC), runs it from the sheet's **Receipts** menu and mails the receipts.

**Out of scope (deliberately):** it does not email or send receipts, and it never edits the sheet.

## Start here
- **Open / edit:** `Code_v10_rent_increase_and_vacant.gs`. This is the only current code. There is no build step; the whole file is pasted into Apps Script.
- **Verify:** `node tests/run_tests.js`, then the checklist in `README.md`.
- **Needs from you:** access to the Google Sheet and to the Drive receipts folder (its link is at the top of the code).

## Current state
| Area | Status | Notes |
|---|---|---|
| Monthly receipts, combined PDF | Working | Run monthly in Google through November 2026 with the v9 code |
| Next year's rent on December receipts | Working in tests | v10. Not yet run inside Google |
| PROPERTY VACANT pages | Working in tests | v10. Not yet run inside Google |
| Different mailing address for a tenant | Working | List in the code; one tenant uses it |
| v10 installed in Apps Script | Not confirmed | The user has to paste it in |

**Last checks actually run (2026-12-17):**
- Offline tests: 10 of 10 passed.
- v10 run against the live sheet's data with Google services faked: 30 paid December receipts all matched the tracker (25 go up $100, 5 unchanged), 1 vacant page, no warnings. Total January rent for those 30: $62,739 against $60,239 in December.
- January to November output was identical to v9 on the same data.
- Pages were printed to PDF in Chrome and looked at: each fits one Letter page.

## Architecture
- **Form:** one `.gs` file. The logo and four Montserrat fonts are stored inside it as long text blocks, which is why it is about 195 KB.
- **Flow:** menu → side panel (month, then tenant) → `initQueue` reads the sheet and stores a queue in Script Properties → `processBatch` makes the PDFs, continuing in batches if it runs long → `buildCombinedPdf`.
- **Rent roll tabs:** `10351 LEHIGH AVE`, `10361 LEHIGH AVE`, `HOUSES`, `1110`, `1116`, `1122`. Each unit is a block: a header row with the address in column A and `BASE RENT ($)` in column C, then 12 rows such as `12) December`. Columns: A month, B tenant, C base rent, D extra charge, E description, F late fee, G late fee waive, H method, I date, J received, K balance, L on time. The code depends on this order.
- **Rent Increase Tracker tab:** columns are found by header text, so they can move. `getNextRent` matches on street + unit + tenant name. It ignores Ave/St/Ct, accents and initials, because the two tabs spell some units and names differently (the tracker has `#A`/`#B` for two units that share one address in HOUSES).
- **Year:** taken from the spreadsheet's name (`2026`).
- **Drive output:** `<Tenant>/<Tenant>_<Month>_<Year>.pdf`, `Receipts <Year>/<Month>_<Year>_All_Receipts.pdf`, `vacant months/Vacant - <unit>_<Month>_<Year>.pdf`. A rerun moves the previous PDF to the trash.

## Decisions & why
- **The new rent shows only when the tracker's New Rent Effective Date is in the same month as the next due date.** The user wants it on December receipts only. This gives that without hard-coding December, and a mid-year increase would show on the receipt just before it.
- **The late fee warning uses 10% of the new rent.** The fee shown is for the next month's payment.
- **If the tracker doesn't match, the receipt shows the current rent and the side panel lists what to check.** A wrong new rent on a tenant's receipt is worse than a warning.
- **A unit is vacant when its tenant cell contains "Vacant".** The user asked for a page in the receipt design that says "property vacant", saved in a folder named "vacant months".
- **Vacant pages stay out of the All_Receipts PDF.** That PDF is for receipts that go to tenants.
- **The mailing address override changes only the top address block.** The Rent Amount row keeps the rented unit.
- **The mailing address list stays in the code for now.** A "Mailing Addresses" tab was proposed; the user declined on 2026-12-17 because only one tenant needs it.
- **One code file only.** The user had two identical copies and asked to keep v10. Older versions are kept for rollback only.

## Known issues
- Running a single tenant replaces that month's All_Receipts PDF with just that tenant. Run "All tenants" again afterwards. The user was offered a fix and has not answered.
- If one receipt fails, the error goes only to the Apps Script log, not the side panel.
- When a tenant has a credit from the month before, the Remaining Balance row shows $0.00 even though the credit is included in Total Amount Due.
- This month's extra charge is repeated under next month's Extra Charges.
- Units with no block in the rent roll tabs get no vacant page. On 2026-12-17 that was 10383 56th St, 10411 56th St and the 54th Street lot.
- The Apps Script project has other script files (such as the Deposit Ticket). All files share function names, and those files were not available to check for clashes with the names added in v10.
- Google prints the receipts in Arial; the stored Montserrat fonts do not take effect.

## Roadmap (ordered — start at 1)
1. User installs v10 and runs December, then checks one receipt with an increase, one without, and the vacant page.
2. Two tenants had no December payment entered on 2026-12-17. After it is entered, run "All tenants" again.
3. For January 2027: make sure the new rents are in BASE RENT and that the spreadsheet's name contains 2027.
4. Before December 2027 receipts: update the tracker with 2028 rents and the 01/01/2028 effective date.

**Ideas (not committed):** a "Mailing Addresses" tab (unit, tenant, address, active checkbox, notes) if more tenants ask; single-tenant runs that leave the All_Receipts PDF alone.

## File map
- `Code_v10_rent_increase_and_vacant.gs` — current code
- `OLD_v9_Code_with_different_shipping_address.gs` — previous version, for rollback; the tests compare against it
- `Code_fixed_receipts_v9_8.gs` — older version without mailing addresses; do not install
- `tests/run_tests.js` — offline tests with invented tenants
- `references/Sample pages - made-up names.pdf` — what the receipt and vacant page look like
- `README.md` — install, run and check
- `DESIGN_SYSTEM.md` — colors, type and layout of the pages
- `PROJECT_STATE.json` — machine-readable index
- `AGENTS.md`, `CLAUDE.md` — standing instructions for AI agents
- `CHANGELOG.md` — dated session log
- `HANDOFF.md` — this file

## Continue from here
Ask whether v10 is installed and how the December run went (Roadmap item 1). If something looked wrong, get the side panel message or the PDF, reproduce it in `tests/run_tests.js`, and fix it in the v10 code.
Don't repeat completed work. Ask the user only if required information is genuinely missing. At the end of the session, rewrite this file, append to CHANGELOG.md, and return the updated code with all handoff files.
