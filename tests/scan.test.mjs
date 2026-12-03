import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scanDraft, scanFields, scanMime, scanSchema } from '../lib/data/scan.ts';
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
