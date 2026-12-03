import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { prepareManualAgreement } from '../lib/data/manual.ts';
import { agreementDefaults, validateAgreement, emptyStore } from '../lib/data/domain.ts';

test('blank and partial agreements can be saved without creating blank related records', () => {
  const blank = prepareManualAgreement(agreementDefaults({stamping_due_days:null}), emptyStore);
  validateAgreement(blank.row, blank.validationStore);
  assert.equal(blank.createTenant, false);
  assert.equal(blank.createUnit, false);
  assert.equal(blank.row.status, 'preparation');
  assert.equal(blank.row.stamping_due_days, 14);
  assert.notEqual(agreementDefaults({}).ta_reference, blank.row.ta_reference);
  for (const input of [{tenant_name:'Example Tenant'}, {unit_number:'A6'}, {monthly_rental:5800}, {status:'completed'}]) {
    const plan = prepareManualAgreement(agreementDefaults(input), emptyStore);
    validateAgreement(plan.row, plan.validationStore);
  }
  assert.equal(agreementDefaults({ta_reference:'Existing reference'}).ta_reference, 'Existing reference');
  assert.throws(() => validateAgreement(agreementDefaults({property_id:'unknown'}), emptyStore), /property/);
  assert.throws(() => validateAgreement(agreementDefaults({monthly_rental:-1}), emptyStore), /non-negative/);
});

test('database saves blank drafts, unit-only drafts and partial completion while enforcing links', async () => {
  const db = new PGlite();
  try {
    await db.exec("create role anon; create role authenticated; create schema auth; create function auth.uid() returns uuid language sql as 'select null::uuid';");
    for (const file of ['0001_init.sql','0002_workflow_integrity.sql','0006_configurable_stamping_due.sql','0014_optional_agreement_details.sql']) {
      await db.exec(await readFile(new URL('../supabase/migrations/'+file, import.meta.url),'utf8'));
    }
    const blank=(await db.query('insert into tenancy_agreements default values returning *')).rows[0];
    assert.match(blank.ta_reference,/^TA-/);
    assert.equal(blank.tenant_id,null);
    assert.equal(blank.property_id,null);
    assert.equal(blank.unit_id,null);
    assert.equal(blank.stamping_due_date,null);
    const unit=(await db.query("insert into units(unit_number) values ('Test A6') returning id")).rows[0];
    await db.query('update tenancy_agreements set unit_id=$1, status=$2 where id=$3',[unit.id,'completed',blank.id]);
    await assert.rejects(db.query("update tenancy_agreements set property_id='a0000000-0000-4000-8000-000000000001' where id=$1",[blank.id]),/Unit must belong/);
    await db.query("update tenancy_agreements set stamping_submission_date='2026-12-03', stamping_due_days=null where id=$1",[blank.id]);
    const updated=(await db.query('select stamping_due_date::text as due from tenancy_agreements where id=$1',[blank.id])).rows[0];
    assert.equal(updated.due,'2026-12-17');
  } finally { await db.close(); }
});
