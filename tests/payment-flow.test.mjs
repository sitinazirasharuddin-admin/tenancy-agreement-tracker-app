import {test} from "node:test";
import assert from "node:assert/strict";
import {deadline, milestones, overdue} from "../lib/data/domain.ts";
test("payment and signing are tracked independently",()=>{
 const row={id:"1",status:"signed",signing_date:"2026-12-01",payment_status:"partial"};
 assert.deepEqual(milestones(row).map(s=>s.done),[false,true,false,false]);
 assert.equal(deadline(row),"2026-12-31");
 assert.equal(overdue(row,"2027-01-01"),true);
 assert.equal(overdue({...row,status:"stamping_completed"},"2027-01-01"),false);
});
test("earlier deadline wins and configured follow-up still applies",()=>{
 const row={signing_date:"2026-12-01",stamping_submission_date:"2026-12-20"};
 assert.equal(deadline(row),"2026-12-31");
 assert.equal(deadline({...row,stamping_due_days:7}),"2026-12-27");
 assert.equal(deadline({...row,signing_date:null}),"2027-01-03");
 assert.equal(deadline({}),null);
});
