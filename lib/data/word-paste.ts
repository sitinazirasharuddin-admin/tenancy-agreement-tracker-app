export const pasteLabels = {
  ta_reference:"Agreement reference", tenant_name:"Tenant", property_name:"Property", unit_number:"Unit",
  monthly_rental:"Monthly rental — Year 1 (RM)", monthly_rental_year_2:"Monthly rental — Year 2 (RM)", monthly_rental_year_3:"Monthly rental — Year 3 (RM)",
  total_square_feet:"Total area (sq ft)", signing_date:"Signing date", commencement_date:"Commencement date", expiry_date:"Expiry date",
  person_in_charge:"Person in charge", stamping_submission_date:"Stamping submission date", stamping_fee:"Stamping fee (RM)",
} as const;
export type PasteKey=keyof typeof pasteLabels;
const labels: Array<[PasteKey,string]> = [
  ["ta_reference","(?:agreement reference|ta reference|reference no\\.?|no\\.? rujukan)"],
  ["tenant_name","(?:tenant(?: name)?|name of (?:the )?tenant|lessee(?: name)?|nama penyewa|penyewa)"],
  ["property_name","(?:property(?: name)?|building(?: name)?|nama bangunan|hartanah)"],
  ["unit_number","(?:unit(?: no\\.?| number)?|lot(?: no\\.?| number)?|no\\.? unit)"],
  ["monthly_rental_year_2","(?:monthly rent(?:al)?\\s*[-–—]?\\s*(?:year|tahun)\\s*2|(?:year|tahun)\\s*2\\s*(?:monthly rent(?:al)?|rental|rent)|sewa bulanan tahun 2)"],
  ["monthly_rental_year_3","(?:monthly rent(?:al)?\\s*[-–—]?\\s*(?:year|tahun)\\s*3|(?:year|tahun)\\s*3\\s*(?:monthly rent(?:al)?|rental|rent)|sewa bulanan tahun 3)"],
  ["monthly_rental","(?:monthly rent(?:al)?(?:\\s*[-–—]?\\s*(?:year|tahun)\\s*1)?|(?:year|tahun)\\s*1\\s*(?:monthly rent(?:al)?|rental|rent)|sewa bulanan(?: tahun 1)?)"],
  ["total_square_feet","(?:total (?:area|square feet)|floor area|built[- ]up area|lettable area|keluasan)"],
  ["signing_date","(?:signing date|date of signing|execution date|tarikh tandatangan)"],
  ["commencement_date","(?:commencement date|tenancy commencement date|start date|tarikh mula)"],
  ["expiry_date","(?:expiry date|expiration date|tenancy expiry date|end date|tarikh tamat)"],
  ["person_in_charge","(?:person in charge|pic|pegawai bertanggungjawab)"],
  ["stamping_submission_date","(?:stamping submission date|date submitted for stamping|tarikh penghantaran setem)"],
  ["stamping_fee","(?:stamping fee|stamp duty|duti setem)"],
];
const matchers=labels.map(([key,label])=>({key,re:new RegExp(`^\\s*(?:\\d+[.)]\\s*)?${label}\\s*(\\((?:RM|MYR|sq\\.?\\s*ft|square feet|ft²)\\))?\\s*(?:(?:[:：]|\\t+)\\s*(.*))?$`,"i")}));

function date(value:string):string|null {
  const months=["january","february","march","april","may","june","july","august","september","october","november","december"];
  const ms=["januari","februari","mac","april","mei","jun","julai","ogos","september","oktober","november","disember"];
  let y:number,m:number,d:number;
  let match=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if(match) [,y,m,d]=match.map(Number);
  else {
    match=value.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
    if(match) {d=Number(match[1]);m=Number(match[2]);y=Number(match[3]);}
    else {
      match=value.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)\s*,?\s*(\d{4})$/i);
      if(!match)return null;
      d=Number(match[1]);y=Number(match[3]); const name=match[2].toLowerCase();
      m=months.findIndex(v=>v===name || v.slice(0,3)===name)+1;
      if(!m)m=ms.indexOf(name)+1;
    }
  }
  if(y!<1900 || y!>2200 || !m! || !d!)return null;
  const iso=`${y!}-${String(m!).padStart(2,"0")}-${String(d!).padStart(2,"0")}`;
  const parsed=new Date(iso+"T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===iso?iso:null;
}

function amount(value:string):number|null {
  const match=value.trim().match(/^(?:(?:RM|MYR)\s*)?((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)(?:\s*(?:per month|\/month|monthly|sebulan))?$/i);
  if(!match)return null; const n=Number(match[1].replaceAll(",",""));
  return Number.isFinite(n) && n>=0 && n<=9999999999.99?n:null;
}

export function parseWordPaste(text:string, properties:string[] = []) {
  const candidates=new Map<PasteKey,Array<{value:string|number;source:string}>>();
  const warnings=new Set<string>();
  const add=(key:PasteKey,value:string|number|null,source:string)=>{
    if(value!==null && String(value).trim() && String(value).length<=300) candidates.set(key,[...(candidates.get(key)??[]),{value,source:source.slice(0,600)}]);
  };
  // Word tables lose their visual grid when pasted. Keep section boundaries so
  // deposits, bank details and the optional renewal term cannot become rent/dates.
  const flat=text.replace(/\u00a0/g," ").replace(/\s+/g," ").trim();
  const markers=[...flat.matchAll(/\bSection\s+(\d{1,2})\b/gi)];
  const sections=new Map<number,string>();
  for(let i=0;i<markers.length;i++) {
    const n=Number(markers[i][1]);
    const body=flat.slice(markers[i].index!+markers[i][0].length,markers[i+1]?.index??flat.length).trim();
    // Duplicate schedules are ambiguous; don't silently replace earlier details.
    if(sections.has(n)) {warnings.add("Multiple schedules found. Paste one agreement schedule at a time.");return {draft:{},sources:{},warnings:[...warnings]};}
    sections.set(n,body);
  }
  const tenant=sections.get(2)??"", premises=sections.get(3)??"", rental=sections.get(4)??"";
  const schedule=/name and address of (?:the )?tenant/i.test(tenant) && /description of (?:the )?demised premises/i.test(premises);
  if(schedule) {
    const name=tenant.match(/\bName\s*[:：]\s*(.+?)(?=\s+(?:NRIC|IC|Passport|Registration|Company No\.?|Address)\b|$)/i);
    if(name)add("tenant_name",name[1].trim(),`Tenant name: ${name[1].trim()}`);
    const address=premises.replace(/^description of (?:the )?demised premises\s*[:：]?\s*/i,"").split(/lettable area/i)[0].trim();
    const unit=address.match(/^(?:Apartment|Unit|Suite|Lot)\s+([a-z0-9][a-z0-9 /&-]*?)(?=,|\s+(?:at|in)\s)/i);
    if(unit)add("unit_number",unit[1].trim(),address);
    // Match explicit portfolio names first; one known address alias is supported.
    const known=properties.filter(p=>address.toLowerCase().includes(p.toLowerCase()) || (p.toLowerCase()==="the stories of taman tunku" && /\btaman tunku\b/i.test(address)));
    if(known.length===1) {
      add("property_name",known[0],address);
      if(!address.toLowerCase().includes(known[0].toLowerCase()))warnings.add("Property matched from the Taman Tunku address. Confirm the selected property before saving.");
    } else if(!known.length && unit) {
      const location=address.slice(unit[0].length).replace(/^\s*,\s*/,"").split(",")[0].trim();
      if(location && !/\d{5}/.test(location))add("property_name",location,address);
    } else if(known.length>1) warnings.add("More than one property matches the premises. Choose the property manually.");
    const area=premises.match(/lettable area\s*[:：]?\s*(?:approximately\s*)?([\d,]+(?:\.\d+)?)\s*(?:sq\.?\s*ft|ft2|ft²|square feet)\b/i);
    if(area)add("total_square_feet",amount(area[1]),area[0]);
    const dateToken="(?:\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[/.]\\d{1,2}[/.]\\d{4}|\\d{1,2}(?:st|nd|rd|th)?\\s+[A-Za-z]+\\s+\\d{4})";
    const range=new RegExp(`(${dateToken})\\s*(?:[–—-]|to)\\s*(${dateToken})`,"i");
    const term=sections.get(8)??"";
    const termDates=/^tenancy term\b/i.test(term)?term.match(range):null;
    if(termDates) {add("commencement_date",date(termDates[1]),termDates[0]);add("expiry_date",date(termDates[2]),termDates[0]);}
    const start=(sections.get(9)??"").match(new RegExp(`^tenancy commencement date\\s*[:：]?\\s*(${dateToken})`,"i"));
    if(start)add("commencement_date",date(start[1]),start[0]);
    // Only accept the observed Year | Term | Area(ft2) | Monthly Rental(RM) table.
    const table=rental.match(/Year\s+Tenancy Term\s+Lettable Area\s*\(\s*(?:ft2|ft²|sq\.?\s*ft)\s*\)\s+Monthly Rental\s*\(RM\)\s+(.+?)(?=\(The Monthly|Monthly Rental Payment|\bb\)|$)/i);
    if(table) {
      const number="(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?";
      const rows=[...table[1].matchAll(new RegExp(`(?:^|\\s)([123])\\s+(${dateToken})\\s*(?:[–—-]|to)\\s*(${dateToken})\\s+(${number})\\s+(?:RM\\s*)?(${number})(?=\\s|$)`,"gi"))];
      for(const row of rows) {
        const key:PasteKey=row[1]==="1"?"monthly_rental":row[1]==="2"?"monthly_rental_year_2":"monthly_rental_year_3";
        add(key,amount(row[5]),`Year ${row[1]} monthly rental (RM): ${row[5]}`);
        add("total_square_feet",amount(row[4]),`Rental table area (sq ft): ${row[4]}`);
      }
      if(!termDates && rows.length) {
        add("commencement_date",date(rows[0][2]),rows[0][0]);
        add("expiry_date",date(rows[rows.length-1][3]),rows[rows.length-1][0]);
      }
    }
  }
  const lines=text.replace(/\r\n?/g,"\n").replace(/\u00a0/g," ").split("\n").map(v=>v.trim()).filter(Boolean);
  for(let i=0;!schedule && i<lines.length;i++) {
    for(const {key,re} of matchers) {
      const match=lines[i].match(re); if(!match)continue;
      let raw=match[2]?.trim() || "";
      if(!raw && lines[i+1] && !matchers.some(v=>v.re.test(lines[i+1]))) raw=lines[i+1];
      if(!raw)break;
      const source=`${lines[i]}${match[2]?.trim()?"":` ${raw}`}`;
      let value:string|number|null=raw;
      if(key.endsWith("_date"))value=date(raw);
      else if(key.includes("rental") || key==="stamping_fee")value=amount(raw);
      else if(key==="total_square_feet") {
        const unit=/(?:sq\.?\s*ft|square feet|ft²)/i;
        value=unit.test(source)?amount(raw.replace(/\s*(?:sq\.?\s*ft|square feet|ft²)\.?$/i,"")):null;
      } else if(raw.length>300 || /[<>]/.test(raw))value=null;
      if(value===null) warnings.add(`${pasteLabels[key]} could not be read safely. Enter it manually.`);
      else candidates.set(key,[...(candidates.get(key)??[]),{value,source}]);
      break;
    }
  }
  const draft:Record<string,string|number>={},sources:Partial<Record<PasteKey,string>>={};
  for(const [key,items] of candidates) {
    if(new Set(items.map(v=>String(v.value).trim().toLowerCase())).size>1) {
      warnings.add(`${pasteLabels[key]} has conflicting values. Enter it manually.`);continue;
    }
    draft[key]=items[0].value;sources[key]=items[0].source;
  }
  return {draft,sources,warnings:[...warnings]};
}
