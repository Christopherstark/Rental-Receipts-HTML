# Gallarzo LLC Rental Receipts

Makes monthly PDF rent receipts from the Gallarzo LLC rent roll Google Sheet and saves them in Google Drive.

## Install or update
1. Open the Google Sheet, then **Extensions > Apps Script**.
2. Copy the current receipt code somewhere safe.
3. Replace everything in the receipt script file with `Code_v10_rent_increase_and_vacant.gs`. Leave other script files, such as the Deposit Ticket, alone.
4. Save, then reload the sheet. Google may ask you to approve access the first time.

## Use it
**Receipts > Generate Receipts...**, choose the month, then "All tenants" or one tenant. Vacant units are at the end of the list. Read the message at the end: anything under PLEASE CHECK needs a look.

## Send a tenant's receipts to a different address
Near the top of the code, add a line to `TENANT_ADDRESS_OVERRIDES`. Put a comma after every line except the last. Spell the name as it is in the rent roll.

```
"First Tenant": "123 Street, City CA 90000",
"Second Tenant": "456 Street, City CA 90000"
```

## Verify
Offline tests (needs Node.js; uses invented tenants and touches nothing in Google):

```
node tests/run_tests.js
```

After installing, run December and check:
- [ ] A tenant with an increase: January rent matches the tracker, and the increase line shows.
- [ ] A tenant without an increase: no increase line.
- [ ] The vacant unit's page is in the "vacant months" folder.
- [ ] The All_Receipts PDF has one page per paid tenant.

## Real side effects
Running it in Google saves PDFs to Drive and moves the previous PDF of the same name to the trash. It sends nothing and does not change the sheet. A single-tenant run replaces the month's All_Receipts PDF with only that tenant.

## Go back to the old version
Paste `OLD_v9_Code_with_different_shipping_address.gs` the same way.

## External requirements
A Google account with access to the sheet and to the Drive receipts folder. No keys or passwords.

## Where things are
See the File map in `HANDOFF.md`.
