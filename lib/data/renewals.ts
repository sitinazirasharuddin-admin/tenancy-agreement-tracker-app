import type { Row } from "./domain";

export function reminderStart(expiry: string) {
  const date = new Date(expiry + "T00:00:00Z");
  const day = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() - 1, 0);
  date.setUTCDate(Math.min(day, date.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

export function renewals(rows: Row[], today: string) {
  return rows.filter(row => typeof row.expiry_date === "string" &&
    row.expiry_date >= today && reminderStart(row.expiry_date) <= today)
    .sort((a,b) => String(a.expiry_date).localeCompare(String(b.expiry_date)));
}
