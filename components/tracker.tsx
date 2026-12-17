"use client";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import RenewalReminders from "./renewal-reminders";
import AgreementPaste from "./agreement-paste";
import SubmissionChecklist from "./submission-checklist";
import PropertyFolders from "./property-folders";
import {
  loadStore,
  saveRow,
  deleteRow,
  saveManualAgreement,
  setSubmissionCompleted,
} from "@/lib/data";
import {
  emptyStore,
  statuses,
  deadline,
  milestones,
  today,
  label,
  stampingDue,
  overdue,
  urgency,
  type Row,
  type Store,
  type Table,
} from "@/lib/data/domain";
const agreementSections: Record<string, string> = {
  tenant_name: "01 · Tenant & property",
  monthly_rental: "02 · Rental & area",
  person_in_charge: "03 · Workflow & dates",
  stamping_submission_date: "04 · Stamping & payment",
  notes: "05 · Additional notes",
};
type Field = {
  key: string;
  title: string;
  type?: string;
  required?: boolean;
  options?: { value: string; title: string }[];
};
const options = (values: readonly string[]) =>
  values.map((value) => ({ value, title: label(value) }));
const text = (v: unknown) => String(v ?? "");
function propertyPhoto(name: unknown) {
  const value = text(name).toLowerCase();
  if (value.includes("five")) return "/properties/the-five.png";
  if (value.includes("stories")) return "/properties/the-stories.png";
  if (value.includes("millen")) return "/properties/menara-millenium.png";
  return null;
}
function PropertyPhoto({
  name,
  className = "",
}: {
  name: unknown;
  className?: string;
}) {
  const src = propertyPhoto(name);
  return src ? (
    <Image
      className={`property-photo ${className}`}
      src={src}
      alt={text(name)}
      loading={className === "agreement-photo" ? "lazy" : "eager"}
      width={768}
      height={512}
      sizes={
        className === "agreement-photo"
          ? "44px"
          : "(max-width: 760px) 80vw, 400px"
      }
    />
  ) : (
    <div className={`property-placeholder ${className}`} aria-hidden="true">
      ▦
    </div>
  );
}
const names: Record<Table, string> = {
  tenancy_agreements: "Agreement",
  properties: "Property",
  units: "Unit",
  tenants: "Tenant",
  outstanding_actions: "Action",
};
type Props = {
  teamId?: string;
  teamName?: string;
  teamRole?: "admin" | "member";
  onTeamSettings?: () => void;
  onSwitchTeam?: () => void;
  onSignOut?: () => void;
};
export default function Tracker({
  teamId,
  teamName,
  teamRole,
  onTeamSettings,
  onSwitchTeam,
  onSignOut,
}: Props) {
  const [store, setStore] = useState<Store>(emptyStore);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [section, setSection] = useState("Dashboard");
  const [selected, setSelected] = useState<string | null>(null);
  const [editor, setEditor] = useState<{
    table: Table;
    row: Partial<Row>;
  } | null>(null);
  const [formError, setFormError] = useState("");
  const [workflowTarget, setWorkflowTarget] = useState<string | null>(null);
  const [property, setProperty] = useState("");
  const [signed, setSigned] = useState("");
  const [submission, setSubmission] = useState("");
  const [dueDays, setDueDays] = useState("14");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [filterProperty, setFilterProperty] = useState("");
  const [pic, setPic] = useState("");
  const [sort, setSort] = useState("created_at");
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    message: string;
    resolve: (value: boolean) => void;
  } | null>(null);
  function confirmAction(message: string): Promise<boolean> {
    return new Promise((resolve) => setConfirmation({ message, resolve }));
  }
  function answerConfirmation(value: boolean) {
    confirmation?.resolve(value);
    setConfirmation(null);
  }
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!editor || confirmation) return;
    const previous = document.activeElement as HTMLElement | null;
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) setEditor(null);
      if (event.key !== "Tab") return;
      const elements = Array.from(
        dialogRef.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)",
        ) ?? [],
      );
      const first = elements[0],
        last = elements.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      previous?.focus();
    };
  }, [editor, busy, confirmation]);
  async function refresh() {
    setLoading(true);
    setError("");
    try {
      setStore(await loadStore(teamId));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  const find = (table: Table, id: unknown) =>
    store[table].find((row) => row.id === id);
  const tenantName = (ta: Row) => {
    const t = find("tenants", ta.tenant_id);
    return text(t?.company_name || t?.name || "Tenant not entered");
  };
  const openActions = (id: unknown) =>
    store.outstanding_actions.filter((a) => a.ta_id === id && !a.completed);
  const current = store.tenancy_agreements.find((t) => t.id === selected);
  const stages = current ? milestones(current) : [];
  const nextStage = stages.find(stage => !stage.done);
  const limit = stampingDue(current?.signing_date, 30);
  function edit(table: Table, row: Partial<Row> = {}) {
    setWorkflowTarget(null);
    setFormError("");
    setProperty(text(row.property_id));
    setSigned(text(row.signing_date));
    setSubmission(text(row.stamping_submission_date));
    setDueDays(text(row.stamping_due_days ?? 14));
    setEditor({ table, row: table === "tenancy_agreements" ? {
      ...row,
      tenant_name: row.tenant_name ?? text(find("tenants", row.tenant_id)?.company_name || find("tenants", row.tenant_id)?.name),
      unit_number: row.unit_number ?? text(find("units", row.unit_id)?.unit_number),
    } : row });
  }
  async function mutate(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
      setStore(await loadStore(teamId));
      setNotice(message);
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function remove(table: Table, row: Row) {
    if (teamId && teamRole !== "admin") {
      setError("Only team admins can delete records.");
      return;
    }
    if (
      !(await confirmAction(
        `Delete this ${names[table].toLowerCase()} permanently?${table === "tenancy_agreements" ? " Its linked actions will also be deleted." : ""}`,
      ))
    )
      return;
    if (
      await mutate(
        () => deleteRow(table, row.id, store, teamId),
        `${names[table]} deleted.`,
      )
    ) {
      if (selected === row.id) setSelected(null);
    }
  }
  async function transition(ta: Row, next: string) {
    if (
      next === "completed" &&
      !(await confirmAction(
        "Complete this agreement and mark all its outstanding actions completed?",
      ))
    )
      return;
    await mutate(
      () =>
        saveRow("tenancy_agreements", { ...ta, status: next }, store, teamId),
      `Agreement ${label(next).toLowerCase()}.`,
    );
  }
  const references = (table: Table, display: (r: Row) => string) =>
    store[table].map((r) => ({ value: r.id, title: display(r) }));
  function fields(table: Table): Field[] {
    if (table === "tenancy_agreements")
      return [
        {
          key: "tenant_name",
          title: "Tenant",
          required: false,

        },
        {
          key: "property_id",
          title: "Property",
          required: false,
          options: references("properties", (r) => text(r.name)),
        },
        {
          key: "unit_number",
          title: "Unit",
          required: false,

        },
        {
          key: "monthly_rental",
          title: "Monthly rental — Year 1 (RM)",
          type: "number",
        },
        {
          key: "monthly_rental_year_2",
          title: "Monthly rental — Year 2 (RM)",
          type: "number",
        },
        {
          key: "monthly_rental_year_3",
          title: "Monthly rental — Year 3 (RM)",
          type: "number",
        },
        {
          key: "total_square_feet",
          title: "Total area (sq ft)",
          type: "number",
        },
        { key: "person_in_charge", title: "Person in charge", required: false },
        {
          key: "status",
          title: "Status",
          options: options(["payment_pending", ...statuses.filter(s => s !== "payment_pending")]),
          required: false,
        },
        { key: "signing_date", title: "Signing date", type: "date" },
        { key: "commencement_date", title: "Commencement date", type: "date" },
        { key: "expiry_date", title: "Expiry date", type: "date" },
        {
          key: "stamping_submission_date",
          title: "Stamping submission date",
          type: "date",
        },
        {
          key: "stamping_due_days",
          title: "Stamping calculation days",
          type: "number",
          required: false,
        },
        { key: "stamping_fee", title: "Stamping fee (RM)", type: "number" },
        {
          key: "payment_status",
          title: "Payment status",
          options: options(["pending", "partial", "paid", "na"]),
          required: false,
        },
        { key: "notes", title: "Notes", type: "textarea" },
      ];
    if (table === "properties")
      return [
        { key: "name", title: "Property name", required: true },
        { key: "address", title: "Address", type: "textarea" },
      ];
    if (table === "units")
      return [
        {
          key: "property_id",
          title: "Property",
          required: true,
          options: references("properties", (r) => text(r.name)),
        },
        { key: "unit_number", title: "Unit number", required: true },
        { key: "floor", title: "Floor" },
      ];
    if (table === "tenants")
      return [
        { key: "name", title: "Contact name", required: true },
        { key: "company_name", title: "Company name" },
        { key: "contact_email", title: "Email", type: "email" },
        { key: "contact_phone", title: "Phone", type: "tel" },
      ];
    return [
      {
        key: "ta_id",
        title: "Agreement",
        required: true,
        options: references("tenancy_agreements", (r) => tenantName(r)),
      },
      {
        key: "action_type",
        title: "Action type",
        required: true,
        options: options([
          "signing",
          "stamping",
          "payment",
          "filing",
          "drafting",
        ]),
      },
      {
        key: "description",
        title: "Description",
        required: true,
        type: "textarea",
      },
      { key: "due_date", title: "Due date", type: "date" },
      {
        key: "priority",
        title: "Priority",
        required: true,
        options: options(["medium", "high", "low"]),
      },
    ];
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor || busy) return;
    setFormError("");
    const data = new FormData(event.currentTarget);
    const row: Partial<Row> = { ...editor.row };
    for (const f of fields(editor.table)) {
      const value = text(data.get(f.key)).trim();
      row[f.key] =
        value === "" ? null : f.type === "number" ? Number(value) : value;
    }
    if (editor.table === "tenancy_agreements" && workflowTarget && row.status === editor.row.status && !["completed","stamping_completed"].includes(text(row.status))) {
      row.status = row.stamping_submission_date ? "stamping_submitted" : row.signing_date ? "signed" :
        ["paid","na"].includes(text(row.payment_status)) ? "pending_signing" : "payment_pending";
    }
    if (
      editor.table === "tenancy_agreements" &&
      row.status === "completed" &&
      find("tenancy_agreements", editor.row.id)?.status !== "completed" &&
      !(await confirmAction(
        "Complete this agreement and all linked outstanding actions?",
      ))
    )
      return;
    if (
      editor.table === "outstanding_actions" &&
      find("tenancy_agreements", row.ta_id)?.status === "completed" &&
      !row.completed
    ) {
      setFormError("Reopen the agreement before adding an outstanding action.");
      return;
    }
    setBusy(true);
    try {
      const saved =
        editor.table === "tenancy_agreements"
          ? await saveManualAgreement(row, teamId)
          : await saveRow(editor.table, row, store, teamId);
      setStore(await loadStore(teamId));
      setNotice(`${names[editor.table]} saved.`);
      if (editor.table === "tenancy_agreements") setSelected(saved.id);
      setEditor(null);
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const filtered = store.tenancy_agreements
    .filter(
      (t) =>
        (!status || t.status === status) &&
        (!filterProperty || t.property_id === filterProperty) &&
        (!pic || t.person_in_charge === pic) &&
        `${t.ta_reference} ${tenantName(t)} ${find("tenants", t.tenant_id)?.name}`
          .toLowerCase()
          .includes(query.toLowerCase()),
    )
    .sort((a, b) => {
      if (section === "Dashboard") {
        const group = Number(a.status === "completed") - Number(b.status === "completed");
        if (group) return group;
      }
      return sort === "created_at"
        ? text(b.created_at).localeCompare(text(a.created_at))
        : sort === "stamping_due_date" ? (deadline(a) || "9999").localeCompare(deadline(b) || "9999") : text(a[sort] || "9999").localeCompare(text(b[sort] || "9999"));
    });
  function exportCSV() {
    const columns = [
      "ta_reference",
      "tenant",
      "property",
      "unit",
      "status",
      "person_in_charge",
      "signing_date",
      "stamping_due_date",
      "commencement_date",
      "expiry_date",
      "stamping_submission_date",
      "stamping_fee",
      "monthly_rental",
      "monthly_rental_year_2",
      "monthly_rental_year_3",
      "total_square_feet",
      "payment_status",
      "notes",
    ];
    const escape = (v: unknown) => {
      let value = text(v);
      if (/^[=+@\-\t\r]/.test(value)) value = `'${value}`;
      return `"${value.replaceAll('"', '""')}"`;
    };
    const content = [
      columns,
      ...filtered.map((r) =>
        columns.map((c) =>
          c === "tenant"
            ? tenantName(r)
            : c === "property"
              ? find("properties", r.property_id)?.name
              : c === "unit"
                ? find("units", r.unit_id)?.unit_number
                : r[c],
        ),
      ),
    ]
      .map((row) => row.map(escape).join(","))
      .join("\r\n");
    const url = URL.createObjectURL(
      new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "tenancy-agreements.csv";
    a.click();
    URL.revokeObjectURL(url);
  }
  function actionList(rows: Row[]) {
    return (
      <div className="action-list">
        {!rows.length && <p className="empty">No outstanding actions</p>}
        {rows.map((a) => {
          const ta = find("tenancy_agreements", a.ta_id);
          const score = urgency(a, ta);
          return (
            <div className="action" key={a.id}>
              <span
                className={`dot ${a.completed ? "done" : score >= 50 ? "red" : score >= 25 ? "amber" : ""}`}
              />
              <div className="grow">
                <strong>{text(a.description)}</strong>
                <small>
                  <button
                    className="link"
                    onClick={() => setSelected(text(a.ta_id))}
                  >
                    {ta ? tenantName(ta) : "Tenant not entered"}
                  </button>{" "}
                  · {text(a.due_date || "No due date")} · {label(a.priority)}{" "}
                  priority · {a.completed ? "Completed" : `Urgency ${score}`}
                </small>
              </div>
              <div className="row-actions">
                <button
                  disabled={busy}
                  onClick={() =>
                    void mutate(
                      () =>
                        saveRow(
                          "outstanding_actions",
                          { ...a, completed: !a.completed },
                          store,
                          teamId,
                        ),
                      a.completed ? "Action reopened." : "Action completed.",
                    )
                  }
                >
                  {a.completed ? "Reopen" : "Complete"}
                </button>
                <button
                  disabled={busy}
                  onClick={() => edit("outstanding_actions", a)}
                >
                  Edit
                </button>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => void remove("outstanding_actions", a)}
                >
                  Delete
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }
  function agreementTable() {
    return (
      <>
        <div className="filters">
          <input
            aria-label="Search agreements"
            placeholder="Search tenant…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by property"
            value={filterProperty}
            onChange={(e) => setFilterProperty(e.target.value)}
          >
            <option value="">All properties</option>
            {store.properties.map((p) => (
              <option key={p.id} value={p.id}>
                {text(p.name)}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by person in charge"
            value={pic}
            onChange={(e) => setPic(e.target.value)}
          >
            <option value="">All staff</option>
            {Array.from(
              new Set(
                store.tenancy_agreements
                  .map((t) => text(t.person_in_charge))
                  .filter(Boolean),
              ),
            ).map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <select
            aria-label="Sort agreements"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="created_at">Newest first</option>
            <option value="stamping_due_date">Stamping due date</option>
            <option value="signing_date">Signing date</option>
          </select>
        </div>
        <div className="agreement-cards">
          {filtered.map((ta) => (
            <button
              className="agreement-card"
              key={ta.id}
              onClick={() => setSelected(ta.id)}
            >
              <PropertyPhoto
                name={find("properties", ta.property_id)?.name}
                className="agreement-photo"
              />
              <div className="card-top">
                <strong>{tenantName(ta)}</strong>
                <span className={`badge ${ta.status}`}>{label(ta.status)}</span>
              </div>
              <p>
                {text(find("properties", ta.property_id)?.name)} · Unit{" "}
                {text(find("units", ta.unit_id)?.unit_number)}
              </p>
              <p>
                Stamping submitted:{" "}
                {text(ta.stamping_submission_date || "Not set")}
              </p>
              <div className="card-bottom">
                <span className={overdue(ta) ? "overdue" : ""}>
                  {overdue(ta) ? "Overdue · " : "Stamping due: "}
                  <strong className="stamping-due-date">
                    {text(deadline(ta) || "Not set")}
                  </strong>
                </span>
                <span>{openActions(ta.id).length} open actions →</span>
              </div>
            </button>
          ))}
          {!filtered.length && (
            <div className="empty">
              <h3>No tenancy agreements found</h3>
              <button
                className="primary"
                onClick={() => edit("tenancy_agreements")}
              >
                Create New TA
              </button>
            </div>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Tenant</th>
                <th>Property / unit</th>
                <th>Status</th>
                <th>Stamping submission date</th>
                <th>Stamping due date</th>
                <th>In charge</th>
                <th>Open actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((ta) => (
                <tr key={ta.id}>
                  <td>
                    <button
                      className="reference"
                      onClick={() => setSelected(ta.id)}
                    >
                      {tenantName(ta)}
                    </button>
                  </td>
                  <td>
                    {text(find("properties", ta.property_id)?.name)}
                    <small>
                      Unit {text(find("units", ta.unit_id)?.unit_number)}
                    </small>
                  </td>
                  <td>
                    <span className={`badge ${ta.status}`}>
                      {label(ta.status)}
                    </span>
                  </td>
                  <td>{text(ta.stamping_submission_date || "Not set")}</td>
                  <td className={overdue(ta) ? "overdue" : ""}>
                    <strong className="stamping-due-date">
                      {text(deadline(ta) || "Not set")}
                    </strong>
                    <small>
                      {overdue(ta)
                        ? "● Overdue stamping"
                        : !ta.stamping_submission_date
                          ? "Awaiting submission date"
                          : ""}
                    </small>
                  </td>
                  <td>{text(ta.person_in_charge)}</td>
                  <td>
                    <span className="count">{openActions(ta.id).length}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty">
              <h3>No tenancy agreements found</h3>
              <p>Create an agreement or adjust your filters.</p>
              <button
                className="primary"
                onClick={() => edit("tenancy_agreements")}
              >
                Create New TA
              </button>
            </div>
          )}
        </div>
      </>
    );
  }
  return (
    <div
      className={`shell ${teamId ? "private-workspace" : "demo-workspace"} ${teamRole === "member" ? "member-workspace" : ""}`}
    >
      <aside inert={!!editor} aria-label="Workspace navigation">
        <a className="brand" href="/">
          ▦{" "}
          <span>
            Tenancy<span className="brand-sub">LEASING WORKSPACE</span>
          </span>
        </a>
        <div className="nav-title">WORKSPACE</div>
        <button
          className="mobile-menu"
          aria-expanded={menuOpen}
          aria-controls="workspace-nav"
          onClick={() => setMenuOpen(!menuOpen)}
        >
          ☰ Menu
        </button>
        <nav id="workspace-nav" className={menuOpen ? "menu-open" : ""}>
          {["Dashboard", "Agreements", "Properties", "Actions"].map((s, i) => (
            <button
              key={s}
              aria-label={s}
              aria-current={section === s && !current ? "page" : undefined}
              className={section === s && !current ? "active" : ""}
              onClick={() => {
                setSection(s);
                setMenuOpen(false);
                setSelected(null);
                setNotice("");
              }}
            >
              <span>{["◫", "▤", "▦", "☑"][i]}</span>
              {s}
              {s === "Actions" && (
                <b>
                  {
                    store.tenancy_agreements.filter(
                      (ta) => !ta.submission_completed,
                    ).length
                  }
                </b>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <span className="demo-dot" /> {teamName || "Demo workspace"}
          <small>
            {teamId
              ? `${teamRole === "admin" ? "Admin" : "Member"} · Private access`
              : "Shared sample data · No login required"}
          </small>
          {teamId ? (
            <div className="workspace-controls">
              <button onClick={onTeamSettings}>Team settings</button>
              <button onClick={onSwitchTeam}>Switch team</button>
              <button onClick={onSignOut}>Sign out</button>
            </div>
          ) : (
            <a className="private-link" href="/">
              Open private workspace →
            </a>
          )}
        </div>
      </aside>
      <main inert={!!editor}>
        <div className="topbar">
          <span>
            Workspace{" "}
            <span className="muted">
              / {current ? tenantName(current) : section}
            </span>
          </span>
          <span className="demo-tag">
            {teamId ? "PRIVATE TEAM" : "PUBLIC DEMO"}
          </span>
        </div>
        <div className="content">
          <div className="demo-banner" hidden={!!teamId}>
            {teamId
              ? "Private team workspace · Only your team members can access these records."
              : "Demo workspace — use sample information only. Changes are shared with everyone."}
          </div>
          <header className="page-heading">
            <div className="page-intro">
              <p className="eyebrow">LEASING OPERATIONS</p>
              <h1>
                {current
                  ? tenantName(current)
                  : section === "Dashboard"
                    ? "Dashboard"
                    : section}
              </h1>
              <p className="muted">
                {current
                  ? `${text(find("properties", current.property_id)?.name) || "Property not entered"} · Unit ${text(find("units", current.unit_id)?.unit_number) || "not entered"}`
                  : section === "Actions"
                    ? "Your dashboard agreements appear here automatically. Tick when the tenant has completed submission."
                    : section === "Properties" ? "Open a property to manage its units and tenants." : section === "Agreements" ? "Find, review and update your tenancy agreements." : "Your portfolio, deadlines and latest agreements in one place."}
              </p>
            </div>
            <div className="row-actions page-actions">
              {!current && ["Dashboard", "Agreements"].includes(section) && (
                <button onClick={exportCSV} disabled={loading || !!error}>
                  Export CSV ↗
                </button>
              )}
              {teamId && !current && ["Dashboard", "Agreements"].includes(section) && !loading && !error && (
                <AgreementPaste properties={store.properties.map(p => text(p.name))} onDraft={(draft) => {
                  const { property_name, ...values } = draft;
                  const matches = store.properties.filter(p => text(p.name).trim().toLowerCase() === text(property_name).trim().toLowerCase());
                  edit("tenancy_agreements", { ...values, property_id: matches.length === 1 ? matches[0].id : "", notes: property_name ? `Document property: ${property_name}. Imported from pasted Word text; verify before saving.` : "Imported from pasted Word text; verify before saving." });
                }} />
              )}
              {section !== "Actions" && (
                <button
                  className="primary"
                  disabled={loading || busy}
                  onClick={() => edit("tenancy_agreements")}
                >
                  + New TA
                </button>
              )}
            </div>
          </header>
          {error && (
            <div className="alert error" role="alert">
              {error}{" "}
              <button onClick={() => void refresh()} disabled={busy}>
                Retry loading
              </button>
            </div>
          )}
          {notice && (
            <div className="alert success" role="status">
              {notice}
            </div>
          )}
          {loading ? (
            <div aria-label="Loading agreements" className="skeletons">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} />
              ))}
            </div>
          ) : error && !store.tenancy_agreements.length ? (
            <section className="panel empty">
              <h2>Unable to load workspace</h2>
              <p>
                Your records will appear once the database connection is
                available.
              </p>
            </section>
          ) : current ? (
            <>
              <button className="link back" onClick={() => setSelected(null)}>
                ← Back to {section.toLowerCase()}
              </button>
              <section className="panel">
                <div className="panel-heading">
                  <h2>Agreement details</h2>
                  <div className="row-actions">
                    <button onClick={() => edit("tenancy_agreements", current)}>
                      Edit agreement
                    </button>
                    <button
                      className="danger"
                      disabled={busy}
                      onClick={() => void remove("tenancy_agreements", current)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
                <div className="workflow lease-flow">
                  {stages.map((step,i) => (
                    <span key={step.title} className={step.done ? "reached" : ""}>
                      <b>{step.done ? "✓" : i+1}</b>{step.title}
                      <small>{[label(current.payment_status) || "Pending", current.signing_date || "Not signed", step.done ? "Stamped" : current.stamping_submission_date || "Awaiting submission", step.done ? "Completed" : "Pending"][i]}</small>
                    </span>
                  ))}
                </div>
                <div className="lease-deadlines">
                  <div>30-day stamping limit<strong>{limit || "Enter signed date"}</strong></div>
                  <div>Submission + {current.stamping_due_days ?? 14} days<strong>{current.stamping_due_date || "Awaiting submission"}</strong></div>
                  <div className={overdue(current) ? "overdue" : ""}>Earlier deadline<strong>{deadline(current) || "Not set"}</strong></div>
                </div>
                {!stages[2].done && limit && (
                  <p className="partial">
                    {limit < today() ? "30-day limit passed. Check penalty risk immediately." :
                      limit === today() ? "30-day limit is today. Confirm stamping immediately." :
                      "Submit and finish stamping before " + limit + " to avoid penalty risk."}
                    {current.stamping_due_date && String(current.stamping_due_date) > limit ? " The submission timeline exceeds the 30-day limit." : ""}
                  </p>
                )}
                <div className="detail-grid">
                  {[
                    "person_in_charge",
                    "signing_date",
                    "stamping_due_date",
                    "commencement_date",
                    "expiry_date",
                    "stamping_submission_date",
                    "stamping_fee",
                    "monthly_rental",
                    "monthly_rental_year_2",
                    "monthly_rental_year_3",
                    "total_square_feet",
                    "payment_status",
                  ].map((k) => (
                    <div key={k}>
                      <small>
                        {k === "total_square_feet"
                          ? "Total area (sq ft)"
                          : k.startsWith("monthly_rental")
                            ? `Monthly rental — Year ${k === "monthly_rental" ? 1 : k.endsWith("2") ? 2 : 3} (RM)`
                            : label(k)}
                      </small>
                      <strong
                        className={
                          k === "stamping_due_date" && overdue(current)
                            ? "overdue"
                            : ""
                        }
                      >
                        {current[k] == null
                          ? "Not set"
                          : k === "stamping_fee" ||
                              k.startsWith("monthly_rental")
                            ? `RM ${Number(current[k]).toFixed(2)}`
                            : label(current[k])}
                      </strong>
                    </div>
                  ))}
                </div>
                {current.status === "stamping_submitted" &&
                  current.stamping_fee === null && (
                    <p className="partial">
                      Stamping fee is incomplete — edit the agreement to enter
                      the fee.
                    </p>
                  )}
                <p className="notes">
                  {text(current.notes || "No notes yet.")}
                </p>
                {current.status !== "completed" && nextStage && (
                  <div className="next-step">
                    <p><strong>Suggested next step</strong><small>{nextStage.title === "Payment" ? "Collect payment and record the amount status as paid or N/A." : nextStage.action}</small></p>
                    <button className="primary" disabled={busy} onClick={() => {
                      if (nextStage.field === "status") return void transition(current, "completed");
                      if (nextStage.field === "stamping_submission_date" && current.stamping_submission_date)
                        return void transition(current, "stamping_completed");
                      edit("tenancy_agreements", current);
                      setWorkflowTarget(nextStage.field);
                    }}>{nextStage.action}</button>
                  </div>
                )}
              </section>
              <section className="panel">
                <div className="panel-heading">
                  <h2>
                    Outstanding actions{" "}
                    <span className="count">
                      {openActions(current.id).length}
                    </span>
                  </h2>
                  <button
                    disabled={current.status === "completed"}
                    onClick={() =>
                      edit("outstanding_actions", {
                        ta_id: current.id,
                        due_date: current.stamping_due_date,
                        action_type:
                          current.status === "signed" ? "stamping" : "signing",
                      })
                    }
                  >
                    + Add action
                  </button>
                </div>
                {actionList(
                  store.outstanding_actions.filter(
                    (a) => a.ta_id === current.id,
                  ),
                )}
              </section>
            </>
          ) : (
            <>
              {section === "Dashboard" && (
                <>
                  <div className="stats">
                    {[
                      [
                        "Active agreements",
                        store.tenancy_agreements.filter(
                          (t) => t.status !== "completed",
                        ).length,
                        "Across your portfolio",
                      ],
                      [
                        "Overdue stamping",
                        store.tenancy_agreements.filter((t) => overdue(t))
                          .length,
                        "Needs your attention",
                      ],
                      [
                        "Open actions",
                        store.outstanding_actions.filter((a) => !a.completed)
                          .length,
                        "Follow-ups to complete",
                      ],
                      [
                        "Completed",
                        store.tenancy_agreements.filter(
                          (t) => t.status === "completed",
                        ).length,
                        "Signed, stamped & settled",
                      ],
                    ].map(([title, value, caption], i) => (
                      <div className={`stat stat-${i}`} key={title}>
                        <span>{title}</span>
                        <strong>{value}</strong>
                        <small>{caption}</small>
                      </div>
                    ))}
                  </div>
                  <RenewalReminders
                    store={store}
                    tenantName={tenantName}
                    onEdit={(row) => edit("tenancy_agreements", row)}
                  />
                  <div className="status-summary">
                    {statuses.map((s) => (
                      <button
                        key={s}
                        onClick={() => {
                          setStatus(s);
                          setSection("Agreements");
                        }}
                      >
                        {label(s)}{" "}
                        <b>
                          {
                            store.tenancy_agreements.filter(
                              (t) => t.status === s,
                            ).length
                          }
                        </b>
                      </button>
                    ))}
                  </div>
                  {!!store.properties.length && (
                    <section
                      className="featured-properties"
                      aria-label="Featured properties"
                    >
                      <div className="featured-heading">
                        <h2>
                          Featured properties{" "}
                          <span className="count">
                            {store.properties.length}
                          </span>
                        </h2>
                        <button
                          className="link"
                          onClick={() => setSection("Properties")}
                        >
                          Browse all →
                        </button>
                      </div>
                      <div className="property-strip">
                        {store.properties.map((p) => (
                          <button
                            className="property-card"
                            key={p.id}
                            onClick={() => {
                              setFilterProperty(p.id);
                              setStatus("");
                              setQuery("");
                              setPic("");
                              setSection("Agreements");
                            }}
                            aria-label={`View agreements for ${text(p.name)}`}
                          >
                            <PropertyPhoto name={p.name} />
                            <div>
                              <h3>{text(p.name)}</h3>
                              <small>
                                {
                                  store.units.filter(
                                    (u) => u.property_id === p.id,
                                  ).length
                                }{" "}
                                units ·{" "}
                                {
                                  store.tenancy_agreements.filter(
                                    (t) => t.property_id === p.id,
                                  ).length
                                }{" "}
                                agreements
                              </small>
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}
                </>
              )}
              {["Dashboard", "Agreements"].includes(section) && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      Tenancy agreements{" "}
                      <span className="count">{filtered.length}</span>
                    </h2>
                    <span className="muted">Live workspace records</span>
                  </div>
                  {agreementTable()}
                </section>
              )}
              {section === "Dashboard" && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>Needs attention</h2>
                    <button
                      className="link"
                      onClick={() => setSection("Actions")}
                    >
                      View all actions →
                    </button>
                  </div>
                  {actionList(
                    store.outstanding_actions
                      .filter((a) => !a.completed)
                      .sort(
                        (a, b) =>
                          urgency(b, find("tenancy_agreements", b.ta_id)) -
                          urgency(a, find("tenancy_agreements", a.ta_id)),
                      )
                      .slice(0, 5),
                  )}
                </section>
              )}
              {section === "Actions" && (
                <>
                  <SubmissionChecklist
                    store={store}
                    busy={busy}
                    onOpen={setSelected}
                    onToggle={(id, completed) =>
                      void mutate(
                        () => setSubmissionCompleted(id, completed, teamId),
                        completed
                          ? "Tenant submission marked complete."
                          : "Tenant submission marked pending.",
                      )
                    }
                  />
                  {!!store.outstanding_actions.length && (
                    <details className="panel previous-followups">
                      <summary>
                        Previously saved follow-ups (
                        {store.outstanding_actions.length})
                      </summary>
                      {actionList(store.outstanding_actions)}
                    </details>
                  )}
                </>
              )}
              {section === "Properties" && (
                <PropertyFolders
                  store={store}
                  busy={busy}
                  onEdit={edit}
                  onRemove={(table, row) => void remove(table, row)}
                  onOpenAgreement={setSelected}
                  photo={(name) => (
                    <PropertyPhoto name={name} className="entity-photo" />
                  )}
                />
              )}
            </>
          )}
        </div>
      </main>
      <nav
        className="mobile-bottom-nav"
        aria-label="Quick navigation"
        inert={!!editor}
      >
        {[
          ["Dashboard", "◫", "Home"],
          ["Agreements", "▤", "Agreements"],
          ["Actions", "☑", "Actions"],
          ["Properties", "▦", "Properties"],
        ].map(([target, icon, title]) => (
          <button
            key={target}
            aria-label={`Go to ${target.toLowerCase()}`}
            aria-current={section === target && !current ? "page" : undefined}
            className={section === target && !current ? "active" : ""}
            onClick={() => {
              setSection(target);
              setSelected(null);
              setMenuOpen(false);
            }}
          >
            <span aria-hidden="true">{icon}</span>
            {title}
          </button>
        ))}
        {teamId && (
          <button onClick={onTeamSettings}>
            <span aria-hidden="true">⚙</span>Settings
          </button>
        )}
      </nav>
      {editor && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget && !busy) setEditor(null);
          }}
        >
          <section
            className="modal"
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-title"
          >
            <div className="panel-heading">
              <h2 id="editor-title">
                {editor.row.id ? "Edit" : "New"} {names[editor.table]}
              </h2>
              <button
                aria-label="Close form"
                disabled={busy}
                onClick={() => setEditor(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={submit}>
              {workflowTarget && (
                <div className="alert workflow-guidance" role="status">
                  Update {label(workflowTarget)}. You can save incomplete details and return later.
                </div>
              )}
              {editor.table === "tenancy_agreements" && <p className="form-intro">Fill in what you know. All details are optional and can be updated later.</p>}
              <div className="form-grid">
                {fields(editor.table).map((f, i) => (
                  <Fragment key={f.key}>
                  {editor.table === "tenancy_agreements" && agreementSections[f.key] && (
                    <h3 className="form-section-title">{agreementSections[f.key]}</h3>
                  )}
                  <label
                    key={f.key}
                    className={f.type === "textarea" || f.key === "tenant_name" ? "wide" : ""}
                  >
                    {f.title}
                    {f.required && " *"}
                    {f.options ? (
                      <select
                        autoFocus={workflowTarget === f.key}
                        name={f.key}
                        required={f.required}
                        defaultValue={text(
                          editor.row[f.key] ||
                            ([
                              "status",
                              "payment_status",
                              "priority",
                              "action_type",
                            ].includes(f.key)
                              ? f.options[0]?.value
                              : ""),
                        )}
                        key={f.key === "unit_id" ? property : f.key}
                        onChange={
                          f.key === "property_id"
                            ? (e) => setProperty(e.target.value)
                            : undefined
                        }
                      >
                        <option value="">Select {f.title.toLowerCase()}</option>
                        {f.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.title}
                          </option>
                        ))}
                      </select>
                    ) : f.type === "textarea" ? (
                      <textarea
                        name={f.key}
                        required={f.required}
                        defaultValue={text(editor.row[f.key])}
                        rows={3}
                      />
                    ) : (
                      <input
                        autoFocus={workflowTarget ? f.key === workflowTarget : i === 0}
                        name={f.key}
                        type={f.type || "text"}
                        required={f.required}
                        defaultValue={text(
                          f.key === "stamping_due_days"
                            ? (editor.row[f.key] ?? 14)
                            : editor.row[f.key],
                        )}
                        max={f.key === "stamping_due_days" ? 3650 : undefined}
                        step={
                          f.key === "stamping_due_days"
                            ? "1"
                            : f.type === "number"
                              ? "0.01"
                              : undefined
                        }
                        min={f.type === "number" ? "0" : undefined}
                        onChange={
                          f.key === "signing_date" ? (e) => setSigned(e.target.value) : f.key === "stamping_submission_date"
                            ? (e) => setSubmission(e.target.value)
                            : f.key === "stamping_due_days"
                              ? (e) => setDueDays(e.target.value)
                              : undefined
                        }
                      />
                    )}
                  </label>
                  </Fragment>
                ))}
                {editor.table === "tenancy_agreements" && (
                  <p className="calculated wide">
                    Signed date + 30 days: <strong>{stampingDue(signed,30) || "Enter signed date"}</strong><br/>
                    Stamping due date:{" "}
                    <strong>
                      {Number.isInteger(Number(dueDays)) &&
                      Number(dueDays) >= 0 &&
                      Number(dueDays) <= 3650
                        ? stampingDue(submission, dueDays || 14) ||
                          "Set stamping submission date"
                        : "Enter valid calculation days"}
                    </strong>{" "}
                    <small>
                      {signed && submission && Number.isInteger(Number(dueDays)) && Number(dueDays)>=0 && Number(dueDays)<=3650 && String(stampingDue(submission,dueDays || 14)) > String(stampingDue(signed,30)) && <strong className="overdue">30-day limit comes first. </strong>}
                      Automatically calculated: stamping submission date +{" "}
                      {dueDays || "14"} calendar days. Change Stamping
                      calculation days for this agreement.
                    </small>
                  </p>
                )}
              </div>
              {formError && (
                <div role="alert" className="alert error">
                  {formError}
                </div>
              )}
              <footer>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditor(null)}
                >
                  Cancel
                </button>
                <button className="primary" disabled={busy} type="submit">
                  {busy
                    ? "Saving…"
                    : `Save ${names[editor.table].toLowerCase()}`}
                </button>
              </footer>
            </form>
          </section>
        </div>
      )}
      {confirmation && (
        <Confirmation
          message={confirmation.message}
          onAnswer={answerConfirmation}
        />
      )}
    </div>
  );
}

function Confirmation({
  message,
  onAnswer,
}: {
  message: string;
  onAnswer: (value: boolean) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="confirmation-dialog"
      aria-labelledby="confirmation-title"
      onCancel={(event) => {
        event.preventDefault();
        onAnswer(false);
      }}
    >
      <h2 id="confirmation-title">Confirm change</h2>
      <p>{message}</p>
      <footer>
        <button autoFocus onClick={() => onAnswer(false)}>
          Cancel
        </button>
        <button className="primary" onClick={() => onAnswer(true)}>
          Confirm
        </button>
      </footer>
    </dialog>
  );
}
