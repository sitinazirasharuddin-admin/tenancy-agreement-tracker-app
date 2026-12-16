"use client";
import { useEffect, useState } from "react";
import { today, type Store, type Row } from "@/lib/data/domain";
import { renewals } from "@/lib/data/renewals";

const format = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export default function RenewalReminders({store, tenantName, onEdit}: {
  store: Store;
  tenantName: (row: Row) => string;
  onEdit: (row: Row) => void;
}) {
  const [day, setDay] = useState(today);
  useEffect(() => {
    const refresh = () => setDay(today());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const rows = renewals(store.tenancy_agreements, day);
  const missing = store.tenancy_agreements.filter(row => !row.expiry_date).length;
  return <section className="panel renewals" aria-labelledby="renewal-heading">
    <div className="panel-heading">
      <div>
        <h2 id="renewal-heading">Tenancy renewal reminders</h2>
        <small>Expiring within two months. Update the expiry date once renewal is confirmed.</small>
      </div>
      <span className={rows.length ? "renewal-count due" : "renewal-count"}>{rows.length} due</span>
    </div>
    {rows.map(row => {
      const expiry = String(row.expiry_date);
      const days = (Date.parse(expiry) - Date.parse(day)) / 86400000;
      const property = store.properties.find(p => p.id === row.property_id)?.name;
      const unit = store.units.find(u => u.id === row.unit_id)?.unit_number;
      return <div key={row.id} className="renewal-row">
        <div><strong>{tenantName(row)}</strong>
          <small>{[property, unit && "Unit " + unit, row.person_in_charge].filter(Boolean).join(" · ")}</small>
        </div>
        <div><strong>Expires {format.format(new Date(expiry + "T00:00:00Z"))}</strong>
          <small className={days <= 14 ? "overdue" : ""}>{days === 0 ? "Expires today" : days === 1 ? "1 day left" : days + " days left"}</small>
        </div>
        <button onClick={() => onEdit(row)} aria-label={"Review renewal for " + tenantName(row)}>Review renewal</button>
      </div>;
    })}
    {!rows.length && <p className="renewal-note">No upcoming expiries in the next two months.</p>}
    {!!missing && <p className="renewal-note">Expiry date missing on {missing} {missing === 1 ? "agreement" : "agreements"}. Add a date to enable reminders.</p>}
  </section>;
}
