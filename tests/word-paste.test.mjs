import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWordPaste} from '../lib/data/word-paste.ts';
test('Word table tabs, labelled lines and next-line values prefill the agreement',()=>{
 const {draft}=parseWordPaste('Agreement reference: TEST-1\nTenant\tExample Tenant Sdn Bhd\nProperty:\nExample Building\nUnit: A1 & A2\nMonthly rental Year 1 (RM): 2,500.00\nYear 2 rental: RM 2,700 per month\nYear 3 rental: 2900\nTotal area (sq ft): 1,200\nCommencement date: 01/02/2027\nExpiry date: 31 January 2030\nPIC: Example Staff');
 assert.deepEqual(draft,{ta_reference:'TEST-1',tenant_name:'Example Tenant Sdn Bhd',property_name:'Example Building',unit_number:'A1 & A2',monthly_rental:2500,monthly_rental_year_2:2700,monthly_rental_year_3:2900,total_square_feet:1200,commencement_date:'2027-02-01',expiry_date:'2030-01-31',person_in_charge:'Example Staff'});
});
test('do not confuse deposits, annual rent, rates per sqft, or square metres with monthly rent and sqft',()=>{
 const {draft}=parseWordPaste('Deposit: RM 5000\nAnnual rental: RM 30000\nMonthly rental: RM 3.50 per sq ft\nTotal area: 120 sqm\nStamping fee: -20\nStatus: Completed\nRole: admin');
 assert.deepEqual(draft,{});
});
test('conflicts, impossible dates and unlabeled prose stay blank',()=>{
 const r=parseWordPaste('Tenant: A\nTenant: B\nSigning date: 31/02/2027\nExpiry date: 12/31/2029\nThe lease will run for three years from today.');
 assert.deepEqual(r.draft,{});assert.equal(r.warnings.length,3);
});
test('Malay labels, leap dates and zero amounts are supported',()=>{
 assert.deepEqual(parseWordPaste('Nama penyewa: Contoh\nTarikh mula: 29 Februari 2028\nTarikh tamat: 2029-12-31\nSewa bulanan: 0\nKeluasan: 900 square feet').draft,{tenant_name:'Contoh',commencement_date:'2028-02-29',expiry_date:'2029-12-31',monthly_rental:0,total_square_feet:900});
});
test('a following label is never mistaken for a missing value',()=>{
 assert.deepEqual(parseWordPaste('Tenant:\nProperty: Tower\nUnit: A1').draft,{property_name:'Tower',unit_number:'A1'});
 assert.deepEqual(parseWordPaste('').draft,{});
});
