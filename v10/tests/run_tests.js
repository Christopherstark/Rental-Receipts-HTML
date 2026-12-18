// Offline tests for the receipt generator. Run from the project folder:
//   node tests/run_tests.js
//   node tests/run_tests.js --html <folder>   (also writes sample pages to look at)
// Google services are faked and all tenants are invented. Nothing is sent or saved to Drive.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const ROOT = path.join(__dirname, "..");
const CODE = path.join(ROOT, "Code_v10_rent_increase_and_vacant.gs");
const OLD  = path.join(ROOT, "OLD_v9_Code_with_different_shipping_address.gs");
const MONTHS = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function unit(address, tenantOf, rent, opts = {}) {
  const rows = [[address, "", "BASE RENT ($)", "EXTRA CHARGE ($)", "EXTRA CHARGE DESCRIPTION", "LATE FEE ($)", "LATE FEE WAIVE", "PAYMENT METHOD", "PAYMENT DATE", "PAYMENT RECEIVED ($)", "REMAINING BALANCE ($)", "ON TIME?", "NOTES"]];
  MONTHS.forEach((m, i) => {
    const t = typeof tenantOf === "function" ? tenantOf(i) : tenantOf;
    const vacant = /vacant/i.test(t), unpaid = opts.unpaid === i;
    const paid = vacant || unpaid ? 0 : rent + (opts.overpay && opts.overpay[0] === i ? opts.overpay[1] : 0);
    rows.push([(i + 1) + ") " + m, t, vacant || unpaid ? "" : rent, 0, "", 0, "", paid ? "Check #" + (100 + i) : "", paid ? new Date(2026, i, 2) : "", paid, paid ? rent - paid : 0, paid ? "Yes" : "", ""]);
  });
  rows.push(["TOTAL PAID"], []);
  return rows;
}
function fixture() {
  const eff = new Date(2027, 0, 1), sent = new Date(2026, 10, 25);
  const t = (n, a, name, cur, inc) => [n, a, name, "X" + n, cur, inc / cur, 0.081, "OK", inc, cur + inc, sent, eff, true, ""];
  return {
    "100 OAK": [].concat(
      unit("100 Oak Ave, Apt A, Sampletown CA 90001", "Maria T. Sample & Jose Sample", 1500),
      unit("100 Oak Ave, Apt B, Sampletown CA 90001", i => i < 10 ? "Past Renter" : "Vacant", 1600),
      unit("100 Oak Ave, Apt C, Sampletown CA 90001", "Nina Muñoz", 1700, { unpaid: 11 })),
    "HOUSES": [].concat(
      unit("200 Pine, Sampletown CA 90001", "Rodolfo Campos", 2000, { overpay: [11, 20] }),
      unit("300 Elm St, Sampletown CA 90001", "Ana Uno", 1800),       // two units, one address,
      unit("300 Elm St, Sampletown CA 90001", "Beto Dos", 1900)),     // told apart by tenant
    "Rent Increase Tracker": [
      ["2026 CPI RATE:"], [],
      ["#", "Property Address", "Tenant Name", "Lease ID", "2026\nCurrent Rent ($)", "2027\nIncrease %", "AB-1482\nMax %", "Over\nLimit?", "2027\nIncrease Amt ($)", "2027\nNew Rent ($)", "30-Day Notice\nSent Date", "New Rent\nEffective Date", "Notice\nSent?", "Notes"],
      t(1, "100 Oak Ave, Apt A, Sampletown CA 90001", "Maria Sample", 1500, 100),
      t(2, "100 Oak Ave, Apt B, Sampletown CA 90001", "Past Renter", 1600, 100),
      t(3, "100 Oak Ave, Apt C, Sampletown CA 90001", "Nina Munoz", 1700, 100),
      t(4, "200 Pine Ave, Sampletown CA 90001", "Rodolfo Campos", 2000, 100),
      t(5, "300 Elm St #A, Sampletown CA 90001", "Ana Uno", 1800, 0),
      t(6, "300 Elm St #B, Sampletown CA 90001", "Beto Dos", 1900, 50)
    ]
  };
}
function load(file, book) {
  const props = {}, files = [];
  const sheets = Object.entries(book).map(([name, rows]) => {
    const w = Math.max(14, ...rows.map(r => r.length));
    return { getName: () => name, getDataRange: () => ({ getValues: () => rows.map(r => Array.from({ length: w }, (_, i) => r[i] === undefined ? "" : r[i])) }) };
  });
  const ss = { getName: () => "SAMPLE EXPENSES 2026", getSheets: () => sheets, getSheetByName: n => sheets.find(s => s.getName() === n) || null };
  const folder = p => ({
    getFoldersByName: n => ({ hasNext: () => true, next: () => folder(p + "/" + n) }),
    getFilesByName: () => ({ hasNext: () => false }),
    createFile: b => { files.push({ path: p + "/" + b.name, html: b.html }); return { getName: () => b.name, getSize: () => 1e5 }; }
  });
  const blob = (html, name) => ({ html, name, getAs() { return blob(html, name); }, setName(n) { this.name = n; } });
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    PropertiesService: { getScriptProperties: () => ({ setProperty: (k, v) => { props[k] = v; }, getProperty: k => props[k] || null, deleteProperty: k => { delete props[k]; } }) },
    DriveApp: { getFolderById: () => folder("ROOT") },
    Utilities: { newBlob: (h, m, n) => blob(h, n) },
    MimeType: { HTML: 1, PDF: 2 }, Logger: { log: x => { throw new Error("script logged: " + x); } }, Date, JSON
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(file, "utf8"), ctx);
  return {
    ctx,
    run(mode, month, tenant) {
      files.length = 0;
      const q = ctx.initQueue(mode, month, tenant);
      const queue = q.success ? JSON.parse(props.RECEIPT_QUEUE).queue : [];
      const result = q.success ? ctx.processBatch() : q;
      return { queue, result, files: files.slice() };
    }
  };
}

let n = 0;
const test = (name, fn) => { fn(); n++; console.log("ok - " + name); };
const dec = load(CODE, fixture()).run("all", "December");
const by = name => dec.queue.find(q => q.tenantName.includes(name));
const page = part => dec.files.find(f => f.path.includes(part)).html;

test("December uses the tracker's new rent, late fee and due date", () => {
  assert.equal(by("Maria").nextRent, 1600);
  assert.equal(by("Maria").nextLateFee, 160);
  assert.equal(by("Maria").nextDueDate, "01/01/2027");
  assert.ok(page("Maria").includes("Rent Increase Effective 01/01/2027"));
  assert.ok(page("Maria").includes("New Rent Amount"));
});
test("street suffix differences and a shared address still match the right tenant", () => {
  assert.equal(by("Rodolfo").nextRent, 2100);
  assert.equal(by("Beto").nextRent, 1950);
  assert.equal(dec.result.hasWarnings, false);
});
test("no increase means no increase line", () => {
  assert.equal(by("Ana Uno").nextRent, 1800);
  assert.ok(!page("Ana Uno").includes("Rent Increase Effective"));
  assert.ok(!page("Ana Uno").includes("New Rent Amount"));
});
test("a credit is taken off the new rent", () => assert.ok(page("Rodolfo").includes("<h4>TOTAL DUE</h4><p>$2,080.00")));
test("mailing address override changes only the top block", () => {
  assert.ok(/recipient-block"><strong[^>]*>Rodolfo Campos<\/strong>10073 McKinley St/.test(page("Rodolfo")));
  assert.ok(page("Rodolfo").includes("<span>200 Pine</span>"));
});
test("unpaid tenants get no receipt", () => assert.equal(by("Nina"), undefined));
test("vacant unit: own page and folder, kept out of the combined PDF", () => {
  const v = dec.queue.find(q => q.isVacant);
  assert.deepEqual([v.firstVacantMonth, v.monthsVacant, v.lastTenant, v.lastTenantMonth, v.lastRent], ["November", 2, "Past Renter", "October", 1600]);
  assert.ok(dec.files.some(f => f.path === "ROOT/vacant months/Vacant - 100 Oak Ave, Apt B_December_2026.pdf"));
  assert.ok(!page("All_Receipts").includes("PROPERTY VACANT"));
});
test("one vacant unit can be run by itself", () => {
  const s = load(CODE, fixture());
  const label = s.ctx.getTenantsForMonth("December").pop();
  assert.equal(label, "VACANT - 100 Oak Ave, Apt B, Sampletown CA 90001");
  assert.equal(s.run("single", "December", label).files.length, 1);
});
test("warnings: other tenant, missing unit, different rent, notice not sent, no tracker", () => {
  const b = fixture(), t = b["Rent Increase Tracker"];
  t[3][2] = "Someone Else"; t[6][4] = 1999; t[8][12] = false; t.splice(7, 1);
  const msg = load(CODE, b).run("all", "December").result.message;
  ["different tenant", "in the rent roll", "notice as sent", "Ana Uno"].forEach(x => assert.ok(msg.includes(x), x));
  const c = fixture(); delete c["Rent Increase Tracker"];
  assert.ok(load(CODE, c).run("all", "December").result.message.includes("No new rents for January 2027"));
});
test("January to October receipts are the same as v9", () => {
  MONTHS.slice(0, 10).forEach(m => {
    const a = load(CODE, fixture()).run("all", m).files, b = load(OLD, fixture()).run("all", m).files;
    assert.ok(a.length > 0);
    assert.deepEqual(a, b, m);
  });
});
const at = process.argv.indexOf("--html");
if (at !== -1) {
  const out = process.argv[at + 1]; fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, "receipt.html"), page("Maria"));
  fs.writeFileSync(path.join(out, "vacant.html"), page("vacant months"));
}
console.log(n + " tests passed");
