# CHANGELOG — Gallarzo LLC Rental Receipts

_Newest first. One entry per session. Current state is in HANDOFF.md._

## 2026-12-17 — v10.0
**Changed**
- December receipts show January's rent from the Rent Increase Tracker: a "Rent Increase Effective" line in Payment Details, "New Rent Amount" in the next month section, and a late fee based on the new rent.
- Units marked Vacant get a PROPERTY VACANT page in the "vacant months" folder and appear in the tenant list.
- The side panel lists tenants whose tracker row is missing, different, or not marked as notified.
- Added offline tests and the handoff files.

**Decided**
- Built on the version with different mailing addresses, because the November 2026 PDFs show that was the one in use.
- Vacant pages stay out of the All_Receipts PDF, since it holds receipts that go to tenants.
- The mailing address list stays in the code; only one tenant needs it.
- One current code file. Removed the duplicate `Code_with_dofferent_shipping_address.gs` (identical to v10) and corrected "dofferent" to "different" in the old v9 file's name.

**Open**
- Should a single-tenant run leave the All_Receipts PDF alone?

## Before 2026-12-17 — observed baseline
- v9: monthly receipts, combined PDF, late fees, balances and credits. A later v9 file added different mailing addresses. Both files are dated 2026-06-19.
