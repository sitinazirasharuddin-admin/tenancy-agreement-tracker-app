import { z } from "zod";

export const scanFields = {
  ta_reference: "Agreement reference",
  tenant_name: "Tenant",
  property_name: "Property",
  unit_number: "Unit",
  monthly_rental: "Monthly rental — Year 1 (RM)",
  monthly_rental_year_2: "Monthly rental — Year 2 (RM)",
  monthly_rental_year_3: "Monthly rental — Year 3 (RM)",
  total_square_feet: "Total area (sq ft)",
  signing_date: "Signing date",
  commencement_date: "Commencement date",
  expiry_date: "Expiry date",
} as const;
export type ScanKey = keyof typeof scanFields;
const field = z.object({
  value: z.union([z.string().max(300), z.number().finite(), z.null()]),
  evidence: z.string().max(600),
  page: z.number().int().positive().nullable(),
  uncertain: z.boolean(),
});
export const scanSchema = z.object({
  fields: z.object(Object.fromEntries(Object.keys(scanFields).map(k => [k, field])) as Record<ScanKey, typeof field>),
  warnings: z.array(z.string().max(500)).max(12),
});
export type ScanResult = z.infer<typeof scanSchema>;
export const MAX_SCAN_BYTES = 3 * 1024 * 1024;

// This is a per-request transport bound, never a limit on the original document.
export function mergeScans(results: ScanResult[]): ScanResult {
  const fields = {} as ScanResult["fields"];
  const warnings: string[] = [];
  for (const key of Object.keys(scanFields) as ScanKey[]) {
    const candidates = results.map(r => r.fields[key]).filter(f => f.value !== null && f.evidence.trim());
    const certain = candidates.filter(f => !f.uncertain);
    const values = new Set(certain.map(f => String(f.value).trim().toLowerCase()));
    if (values.size > 1) {
      fields[key] = { value: null, uncertain: true, page: null, evidence: certain.map(f => `Page ${f.page ?? "?"}: ${f.value}`).join("; ").slice(0,600) };
      warnings.push(`${scanFields[key]}: conflicting values across pages. Check the document and enter this manually.`);
    } else {
      fields[key] = certain[0] ?? candidates[0] ?? {value:null,evidence:"",page:null,uncertain:true};
    }
  }
  // Missing-field warnings from individual chunks would be misleading after merging.
  warnings.push("All document sections were processed. Check the source quotes and dates against the original before saving.");
  if (results.some(r=>r.warnings.length)) warnings.push("The reader reported missing or ambiguous details in some sections. Check all suggested values against the original, including any handwritten changes.");
  return { fields, warnings };
}

export function scanDraft(result: ScanResult) {
  const draft: Record<string, string | number> = {};
  for (const key of Object.keys(scanFields) as ScanKey[]) {
    const item = result.fields[key];
    if (item.value === null || item.uncertain || !item.evidence.trim()) continue;
    if (key.includes("rental") || key === "total_square_feet") {
      if (typeof item.value === "number" && item.value >= 0 && item.value <= 9999999999.99) draft[key] = item.value;
    } else if (key.endsWith("_date")) {
      const value = String(item.value);
      const parsed = new Date(value + "T00:00:00Z");
      if (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10) === value) draft[key] = value;
    } else if (typeof item.value === "string") draft[key] = item.value.trim();
  }
  return draft;
}

export function scanMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0,5)) === "%PDF-") return "application/pdf";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if ([137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return "image/png";
  return null;
}
