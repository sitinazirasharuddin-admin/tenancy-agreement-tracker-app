import test from "node:test";
import assert from "node:assert/strict";
import { reminderStart, renewals } from "../lib/data/renewals.ts";
test("two calendar months including short months and year rollover", () => {
  assert.equal(reminderStart("2027-02-16"), "2026-12-16");
  assert.equal(reminderStart("2028-04-30"), "2028-02-29");
  assert.equal(reminderStart("2027-04-30"), "2027-02-28");
});
test("include completed paperwork, boundary and today, exclude missing, past and renewed dates", () => {
  const rows = ["2027-02-16", null, "2026-12-15", "2026-12-16", "2027-02-17"].map((expiry_date,id)=>({id,expiry_date,status:"completed"}));
  assert.deepEqual(renewals(rows,"2026-12-16").map(r=>r.id), [3,0]);
  rows[0].expiry_date="2028-02-16";
  assert.deepEqual(renewals(rows,"2026-12-16").map(r=>r.id), [3]);
});
