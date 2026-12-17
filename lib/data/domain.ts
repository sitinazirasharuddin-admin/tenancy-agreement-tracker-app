export const statuses = [
  "preparation", "pending_signing", "payment_pending", "signed",
  "stamping_submitted", "completed",
] as const;

export function displayStatus(status: unknown) {
  return status === "stamping_completed" ? "stamping_submitted" : String(status ?? "");
}
export type Row = {
  id: string;
  [key: string]: string | number | boolean | null;
};
export type Table =
  | "tenancy_agreements"
  | "properties"
  | "units"
  | "tenants"
  | "outstanding_actions";
export type Store = Record<Table, Row[]>;
export function missingWorkflowDetails(
  row: Partial<Row>,
  next: string,
): string[] {
  const missing: string[] = [];
  if (
    statuses.indexOf(next as (typeof statuses)[number]) >=
      statuses.indexOf("signed") &&
    !row.signing_date
  )
    missing.push("signing_date");
  if (
    statuses.indexOf(next as (typeof statuses)[number]) >=
    statuses.indexOf("stamping_submitted")
  ) {
    if (!row.stamping_submission_date) missing.push("stamping_submission_date");
    if (
      row.stamping_fee === null ||
      row.stamping_fee === undefined ||
      row.stamping_fee === ""
    )
      missing.push("stamping_fee");
  }
  if (
    next === "completed" &&
    !["paid", "na"].includes(String(row.payment_status))
  )
    missing.push("payment_status");
  return missing;
}
export const emptyStore: Store = {
  tenancy_agreements: [],
  properties: [],
  units: [],
  tenants: [],
  outstanding_actions: [],
};
export function label(value: unknown) {
  if (value === "pending_signing") return "Pending Signature";
  if (value === "payment_pending") return "Payment Collection";
  if (value === "stamping_completed") return "Stamping Completed";
  return String(value ?? "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
export function today() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function stampingDue(submission: unknown, days: unknown = 14) {
  const count = Number(days);
  if (
    days === null ||
    days === "" ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 3650
  )
    throw new Error(
      "Enter a whole number of stamping days between 0 and 3650.",
    );
  if (!submission) return null;
  const date = new Date(`${submission}T00:00:00Z`);
  if (Number.isNaN(date.getTime()))
    throw new Error("Enter a valid stamping submission date.");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}
export function overdue(ta: Row, date = today()) {
  return (
    !!deadline(ta) &&
    String(deadline(ta)) < date &&
    !["stamping_completed", "completed"].includes(
      String(ta.status),
    )
  );
}
export function urgency(action: Row, ta?: Row, date = today()) {
  if (action.completed) return 0;
  const days = action.due_date
    ? (Date.parse(String(action.due_date)) - Date.parse(date)) / 86400000
    : Infinity;
  return (
    (days < 0 ? 50 : days <= 3 ? 30 : days <= 7 ? 15 : 0) +
    (action.priority === "high" ? 10 : action.priority === "medium" ? 5 : 0) +
    (ta && overdue(ta, date) ? 25 : 0)
  );
}
export function validateAgreement(row: Partial<Row>, store: Store) {
  for (const [key, title] of [
    ["monthly_rental", "Monthly rental — Year 1"],
    ["monthly_rental_year_2", "Monthly rental — Year 2"],
    ["monthly_rental_year_3", "Monthly rental — Year 3"],
    ["total_square_feet", "Total area"],
  ]) {
    const value = row[key];
    if (
      value != null &&
      value !== "" &&
      (!Number.isFinite(Number(value)) || Number(value) < 0)
    )
      throw new Error(`${title} must be a non-negative number.`);
  }
  if (!String(row.ta_reference ?? "").trim())
    throw new Error("Agreement reference is required.");
  if (
    store.tenancy_agreements.some(
      (t) =>
        t.id !== row.id &&
        String(t.ta_reference).toLowerCase() ===
          String(row.ta_reference).trim().toLowerCase(),
    )
  )
    throw new Error("This agreement reference already exists.");
  if (row.tenant_id && !store.tenants.some((t) => t.id === row.tenant_id))
    throw new Error("Choose a tenant.");
  if (row.property_id && !store.properties.some((p) => p.id === row.property_id))
    throw new Error("Choose a property.");
  if (
    row.unit_id && !store.units.some(
      (u) => u.id === row.unit_id && (u.property_id ?? null) === (row.property_id ?? null),
    )
  )
    throw new Error("Choose a unit belonging to this property.");
  if (
    row.expiry_date &&
    row.commencement_date &&
    row.expiry_date < row.commencement_date
  )
    throw new Error("Expiry date must be on or after commencement date.");
  if (
    row.stamping_fee !== null &&
    row.stamping_fee !== undefined &&
    (!Number.isFinite(Number(row.stamping_fee)) || Number(row.stamping_fee) < 0)
  )
    throw new Error("Stamping fee must be a non-negative amount.");
}

export function agreementDefaults(input: Partial<Row>): Partial<Row> {
  return {
    ...input,
    ta_reference: String(input.ta_reference ?? "").trim() || `TA-${crypto.randomUUID()}`,
    status: input.status || "preparation",
    payment_status: input.payment_status || "pending",
    stamping_due_days: input.stamping_due_days ?? 14,
  };
}

export function deadline(ta: Partial<Row>) {
  const limit = stampingDue(ta.signing_date, 30);
  const followUp = ta.stamping_submission_date
    ? stampingDue(ta.stamping_submission_date, ta.stamping_due_days ?? 14)
    : ta.stamping_due_date ? String(ta.stamping_due_date) : null;
  return limit && followUp ? (limit < followUp ? limit : followUp) : limit || followUp;
}

export function milestones(ta: Row) {
  const index = statuses.findIndex(s => s === displayStatus(ta.status));
  return statuses.map((status, i) => ({
    title: label(status), status, active: i === index,
    done: status === "payment_pending" ? ["paid","na"].includes(String(ta.payment_status)) : i < index || ta.status === "completed",
  }));
}

export function nextStep(ta: Row) {
  switch (displayStatus(ta.status)) {
    case "preparation": return {action:"Send for signature", target:"pending_signing"};
    case "pending_signing": return {action:"Start payment collection", target:"payment_pending"};
    case "payment_pending":
      if (!["paid","na"].includes(String(ta.payment_status)))
        return {action:"Record payment", field:"payment_status"};
      return ta.signing_date ? {action:"Mark signed", target:"signed"} : {action:"Enter signed date", field:"signing_date"};
    case "signed":
      if (!ta.signing_date) return {action:"Enter signed date", field:"signing_date"};
      return ta.stamping_submission_date ? {action:"Mark stamping submitted", target:"stamping_submitted"} : {action:"Enter submission date", field:"stamping_submission_date"};
    case "stamping_submitted": return {action:"Complete agreement", target:"completed"};
  }
}

export function guidedStatus(row: Partial<Row>, field: string) {
  if (field === "signing_date" && row.signing_date) return "signed";
  if (field === "stamping_submission_date" && row.stamping_submission_date) return "stamping_submitted";
  return row.status;
}
