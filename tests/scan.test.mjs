import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeScans, scanDraft, scanFields, scanMime, scanSchema } from '../lib/data/scan.ts';
const fixture=()=>({fields:Object.fromEntries(Object.keys(scanFields).map(k=>[k,{value:null,evidence:'',page:null,uncertain:true}])),warnings:[]});
test('scan only prefills supported, evidenced and certain values',()=>{
 const r=fixture();
 r.fields.tenant_name={value:'Example Tenant',evidence:'Tenant: Example Tenant',page:1,uncertain:false};
 r.fields.monthly_rental={value:2500,evidence:'RM 2,500 per month',page:2,uncertain:false};
 r.fields.monthly_rental_year_2={value:3000,evidence:'Unclear',page:2,uncertain:true};
 r.fields.signing_date={value:'2026-02-30',evidence:'illegible date',page:1,uncertain:false};
 r.fields.expiry_date={value:'2029-11-30',evidence:'30 November 2029',page:2,uncertain:false};
 r.fields.total_square_feet={value:-2,evidence:'2',page:1,uncertain:false};
 r.fields.unit_number={value:'B-01',evidence:'',page:1,uncertain:false};
 assert.deepEqual(scanDraft(scanSchema.parse(r)),{tenant_name:'Example Tenant',monthly_rental:2500,expiry_date:'2029-11-30'});
});

test('large document merges evidence across pages without overwriting conflicting values',()=>{
 const first=fixture(),last=fixture();
 first.fields.tenant_name={value:'Example Tenant',evidence:'Lessee Example Tenant',page:1,uncertain:false};
 first.fields.monthly_rental={value:2500,evidence:'Monthly rental 2500',page:2,uncertain:false};
 last.fields.monthly_rental={value:2600,evidence:'Monthly rental 2600',page:48,uncertain:false};
 last.fields.expiry_date={value:'2029-12-31',evidence:'31 December 2029',page:48,uncertain:false};
 const result=mergeScans([first,last]);
 assert.equal(result.fields.monthly_rental.uncertain,true);
 assert.equal(result.fields.monthly_rental.value,null);
 assert.equal(result.fields.expiry_date.page,48);
 assert.deepEqual(scanDraft(result),{tenant_name:'Example Tenant',expiry_date:'2029-12-31'});
 assert.match(result.warnings[0],/conflicting/);
 assert.equal(scanSchema.safeParse(result).success,true);
});

test('uncertain later pages do not erase evidence and every missing field stays blank',()=>{
 const first=fixture(),last=fixture();
 first.fields.unit_number={value:'A1',evidence:'Premises A1',page:4,uncertain:false};
 last.fields.unit_number={value:'A2',evidence:'unclear',page:5,uncertain:true};
 assert.deepEqual(scanDraft(mergeScans([first,last])),{unit_number:'A1'});
 assert.deepEqual(scanDraft(mergeScans([fixture()])),{});
});
test('model output cannot set IDs, roles or completion status',()=>{
 const r=fixture(); r.fields.role={value:'admin'}; r.fields.id={value:'other-team'}; r.status='completed';
 assert.deepEqual(scanDraft(scanSchema.parse(r)),{});
 assert.equal(scanSchema.safeParse({fields:{},warnings:[]}).success,false);
});
test('upload content signature must be PDF, JPEG or PNG',()=>{
 assert.equal(scanMime(new TextEncoder().encode('%PDF-1.4')), 'application/pdf');
 assert.equal(scanMime(new Uint8Array([255,216,255,224])), 'image/jpeg');
 assert.equal(scanMime(new Uint8Array([137,80,78,71,13,10,26,10])), 'image/png');
 assert.equal(scanMime(new TextEncoder().encode('<html>fake.pdf</html>')),null);
 assert.equal(scanMime(new Uint8Array()),null);
});
