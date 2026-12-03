import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWordPaste} from '../lib/data/word-paste.ts';
const schedule=`SCHEDULE 1
Section 1\tDate of this Agreement
Section 2\tName and address of the Tenant\tName : EXAMPLE TENANT BIN EXAMPLE
NRIC No. : TEST-ID
Address : Example address
Section 3\tDescription of the Demised Premises\tApartment A6, Taman Tunku, Bukit Tunku 50480 Kuala Lumpur.
Lettable Area : Approximately 1,270 ft2 as demarcated in the Floor Plan.
Section 4\ta) Monthly Rental (Excl. Taxes)\tThe agreed Monthly Rental for the Tenancy Term is as per the table below:-
Year\tTenancy Term\tLettable Area (ft2)\tMonthly Rental (RM)
1\t6/11/2026 – 5/11/2027\t1,270\t5,800.00
(The Monthly Rental is inclusive of monthly service charges but is exclusive of electricity.)
b) Monthly Rental Payment Due Date\tOn or before the seventh day of the month
c) Mode of payment\tAccount Name : EXAMPLE LANDLORD SDN BHD
Section 5\tSecurity Deposit\tRM11,600.00
Section 6\tUtilities Deposit\tRM2,900.00
Section 7\tAdministrative Fee\tRM500.00
Section 8\tTenancy Term\tOne (1) year commencing from 6 November 2026 to 5 November 2027.
Section 9\tTenancy Commencement Date\t6 November 2026.
Section 10\tPermitted Use\tResidential
Section 11\tRenewed Term\t6 November 2027 to 5 November 2028.`;
test('Schedule 1 detects seven fields while excluding NRIC, bank details, deposits and renewal dates',()=>{
 const result=parseWordPaste(schedule,['The Stories of Taman Tunku','Menara Millenium']);
 assert.deepEqual(result.draft,{tenant_name:'EXAMPLE TENANT BIN EXAMPLE',unit_number:'A6',property_name:'The Stories of Taman Tunku',total_square_feet:1270,commencement_date:'2026-11-06',expiry_date:'2027-11-05',monthly_rental:5800});
 assert.ok(!JSON.stringify(result).includes('TEST-ID'));
});
test('Schedule supports line-wrapped table cells and conflicting dates remain blank',()=>{
 const r=parseWordPaste(schedule.replaceAll('\t','\n').replace('6 November 2026.','7 November 2026.'));
 assert.equal(r.draft.monthly_rental,5800);
 assert.equal(r.draft.property_name,'Taman Tunku');
 assert.equal(r.draft.commencement_date,undefined);
 assert.equal(r.draft.expiry_date,'2027-11-05');
});
test('different rental table column order is not guessed and duplicate schedules are rejected',()=>{
 const r=parseWordPaste(schedule.replace('Lettable Area (ft2)\tMonthly Rental (RM)','Monthly Rental (RM)\tLettable Area (ft2)'));
 assert.equal(r.draft.monthly_rental,undefined);
 assert.deepEqual(parseWordPaste(schedule+'\n'+schedule).draft,{});
});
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
