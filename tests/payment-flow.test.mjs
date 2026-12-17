import {test} from "node:test";
import assert from "node:assert/strict";
import {deadline, milestones, overdue, guidedStatus, nextStep} from "../lib/data/domain.ts";
test("payment and signing are tracked independently",()=>{
 const row={id:"1",status:"signed",signing_date:"2026-12-01",payment_status:"partial"};
 assert.deepEqual(milestones(row).map(s=>s.done),[true,true,false,false,false,false]);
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

test("guided edits keep drafts and advance only on the relevant date",()=>{
 const row={id:"test",status:"preparation"};
 row.status=nextStep(row).target;
 assert.equal(row.status,"pending_signing");
 row.status=nextStep(row).target;
 assert.equal(row.status,"payment_pending");
 assert.equal(nextStep(row).field,"payment_status");
 row.payment_status="paid";
 assert.equal(nextStep(row).field,"signing_date");
 assert.equal(guidedStatus(row,"signing_date"),"payment_pending");
 row.signing_date="2026-12-01";
 row.status=guidedStatus(row,"signing_date");
 assert.equal(nextStep(row).field,"stamping_submission_date");
 row.stamping_submission_date="2026-12-05";
 row.status=guidedStatus(row,"stamping_submission_date");
 assert.equal(nextStep(row).target,"completed");
 assert.equal(nextStep({...row,status:"stamping_completed"}).target,"completed");
 assert.equal(nextStep({...row,status:"completed"}),undefined);
});
