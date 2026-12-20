import Link from "next/link";
import { BrandImage } from "./brand";
import {
  AdminForm,
  AdminLogout,
  PasswordSettings,
  type Field,
} from "./admin-controls";
import type { AdminRow } from "@/server/admin-data";
import type { AdminFilters, Dataset } from "@/modules/accounts/admin";
import { UiIcon, type IconName } from "./ui-icon";

export const navigation: [string, string, IconName][] = [
  ["", "Dashboard", "dashboard"],
  ["businesses", "Businesses", "store"],
  ["employees", "Employees", "users"],
  ["subscriptions", "Subscriptions", "subscription"],
  ["payments", "Payments", "payments"],
  ["activity", "Activity Logs", "activity"],
  ["reports", "Reports & Exports", "reports"],
  ["settings", "Settings", "settings"],
];
export function AdminShell({
  active,
  email,
  children,
}: {
  active: string;
  email: string;
  children: React.ReactNode;
}) {
  return (
    <div className="ad-shell">
      <aside className="ad-sidebar">
        <Link href="/admin" className="ad-logo">
          <BrandImage />
        </Link>
        <small>ADMINISTRATION</small>
        <nav aria-label="Administration">
          {navigation.map(([path, label, icon]) => (
            <Link
              key={path}
              href={"/admin" + (path ? "/" + path : "")}
              aria-current={active === path ? "page" : undefined}
            >
              <span><UiIcon name={icon}/></span>
              {label}
            </Link>
          ))}
        </nav>
        <div className="ad-sidebar-footer">
          <div>
            <strong>Platform administrator</strong>
            <br />
            <small>{email}</small>
          </div>
          <AdminLogout />
        </div>
      </aside>
      <main className="ad-main">
        <div className="ad-topbar">
          <span>
            Workspace /{" "}
            {navigation.find((n) => n[0] === active)?.[1] ?? "Details"}
          </span>
          <span>● Administrator access</span>
        </div>
        <div className="ad-content">{children}</div>
      </main>
    </div>
  );
}
export function Heading({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="ad-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {children}
    </header>
  );
}
export function Pill({ value }: { value: unknown }) {
  return (
    <span className={"ad-pill " + String(value)}>{String(value ?? "—")}</span>
  );
}
export const value = (v: unknown) =>
  v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v);
export function date(v: unknown) {
  return v
    ? new Date(String(v)).toLocaleString("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "UTC",
      }) + " UTC"
    : "—";
}
export function Stats({ counts }: { counts: Record<string, number> }) {
  const order = [
    "Businesses",
    "Active businesses",
    "Suspended businesses",
    "Employees",
    "Total subscriptions",
    "Active subscriptions",
    "Expired subscriptions",
    "Pending subscriptions",
    "Unpaid subscriptions",
    "Overdue subscriptions",
  ];
  return (
    <div className="ad-grid">
      {Object.entries(counts)
        .sort(([a], [b]) => order.indexOf(a) - order.indexOf(b))
        .map(([label, count]) => (
          <div className="ad-stat" key={label}>
            <span>{label}</span>
            <strong>{Number(count).toLocaleString()}</strong>
          </div>
        ))}
    </div>
  );
}
export function Exports({
  kind,
  filters,
}: {
  kind: string;
  filters: AdminFilters;
}) {
  const query = new URLSearchParams(
    Object.entries(filters)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, String(v)]),
  );
  query.set("dataset", kind);
  return (
    <div className="ad-actions" aria-label="Export filtered records">
      {["csv", "xlsx", "pdf"].map((format) => (
        <a
          key={format}
          href={"/api/admin/export?" + query + "&format=" + format}
        >
          {format.toUpperCase()} ↓
        </a>
      ))}
    </div>
  );
}
export function Filters({
  kind,
  filters,
}: {
  kind: string;
  filters: AdminFilters;
}) {
  return (
    <form className="ad-filters">
      <label>
        Search
        <input
          name="q"
          defaultValue={filters.q}
          placeholder="Search records…"
          maxLength={160}
        />
      </label>
      <label>
        Status
        <input
          name="status"
          defaultValue={filters.status}
          placeholder={kind === "activity" ? "Action type" : "All statuses"}
          list="admin-status-options"
        />
      </label>
      <datalist id="admin-status-options">
        {(kind === "subscriptions"
          ? ["active", "expired", "pending"]
          : kind === "businesses"
            ? ["active", "suspended", "archived"]
            : ["active", "suspended"]
        ).map((v) => (
          <option key={v}>{v}</option>
        ))}
      </datalist>
      {kind === "businesses" && (
        <label>
          Business type
          <select name="type" defaultValue={filters.type}>
            <option value="">All types</option>
            <option value="restaurant">Restaurant</option>
            <option value="store">Store</option>
          </select>
        </label>
      )}
      {kind === "subscriptions" && (
        <label>
          Payment
          <select name="payment" defaultValue={filters.payment}>
            {["", "paid", "unpaid", "partial", "free", "overdue"].map((v) => (
              <option key={v} value={v}>
                {v || "All payments"}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        From (UTC)
        <input name="from" type="date" defaultValue={filters.from} />
      </label>
      <label>
        Through (UTC)
        <input name="to" type="date" defaultValue={filters.to} />
      </label>
      <label>
        Sort
        <select name="sort" defaultValue={filters.sort}>
          {[
            "created_at",
            "name",
            "business",
            "status",
            "expires_at",
            "amount",
            "action",
            "email",
          ].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </label>
      <label>
        Order
        <select name="direction" defaultValue={filters.direction}>
          <option value="desc">Descending</option>
          <option value="asc">Ascending</option>
        </select>
      </label>
      {filters.storeId && (
        <input type="hidden" name="storeId" value={filters.storeId} />
      )}
      <button>Apply filters</button>
      <Link className="ad-subtle" href={"/admin/" + kind}>
        Reset
      </Link>
    </form>
  );
}
const columns: Record<Dataset, string[]> = {
  businesses: [
    "name",
    "business_type",
    "owner_name",
    "email",
    "employees",
    "created_at",
    "subscription_status",
    "status",
  ],
  employees: ["name", "business", "email", "role", "status", "created_at"],
  subscriptions: [
    "business",
    "plan",
    "activated_at",
    "expires_at",
    "price",
    "currency",
    "payment_status",
    "subscription_status",
    "remaining_days",
    "overdue",
  ],
  payments: ["business", "amount", "currency", "paid_at", "reference", "actor"],
  activity: ["action", "actor", "business", "created_at", "details"],
  accounts: ["name", "email", "role", "status", "created_at"],
  operations: [
    "kind",
    "amount",
    "business",
    "actor",
    "created_at",
    "request_key",
  ],
};
export function DataTable({ kind, rows }: { kind: Dataset; rows: AdminRow[] }) {
  if (!rows.length)
    return (
      <div className="ad-empty">
        No matching records. Try changing your filters.
      </div>
    );
  return (
    <div className="ad-table-wrap">
      <table>
        <thead>
          <tr>
            {columns[kind].map((c) => (
              <th key={c}>{c.replaceAll("_", " ")}</th>
            ))}
            {["businesses", "accounts", "subscriptions"].includes(kind) && (
              <th>Actions</th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, index) => (
            <tr
              key={String(r.id) + String(r.store_id) + index}
              className={r.overdue ? "ad-overdue" : ""}
            >
              {columns[kind].map((c) => (
                <td key={c}>
                  {c === "details" ? (
                    <details>
                      <summary>View details</summary>
                      <pre style={{ whiteSpace: "pre-wrap", maxWidth: 500 }}>
                        {JSON.stringify(r[c], null, 2)}
                      </pre>
                    </details>
                  ) : c === "name" && kind === "businesses" ? (
                    <Link href={"/admin/businesses/" + r.id}>
                      {value(r[c])}
                    </Link>
                  ) : c === "business" ? (
                    <Link href={"/admin/businesses/" + (r.store_id ?? r.id)}>
                      {value(r[c])}
                    </Link>
                  ) : [
                      "status",
                      "subscription_status",
                      "payment_status",
                    ].includes(c) ? (
                    <Pill value={r[c]} />
                  ) : c === "overdue" ? (
                    r[c] ? (
                      <Pill value="overdue" />
                    ) : (
                      "—"
                    )
                  ) : c.endsWith("_at") ? (
                    date(r[c])
                  ) : (
                    value(r[c])
                  )}
                </td>
              ))}
              {kind === "businesses" && (
                <td>
                  <Link
                    className="ad-subtle"
                    href={"/admin/businesses/" + r.id}
                  >
                    Manage →
                  </Link>
                </td>
              )}
              {kind === "subscriptions" && (
                <td>
                  <Link
                    className="ad-subtle"
                    href={"/admin/subscriptions/" + r.id}
                  >
                    Details & billing →
                  </Link>
                </td>
              )}
              {kind === "accounts" && (
                <td>
                  {r.role !== "platform_admin" && (
                    <AdminForm
                      payload={{
                        action: "account",
                        userId: r.id,
                        disabled: r.status === "active",
                      }}
                      label={r.status === "active" ? "Suspend" : "Activate"}
                      confirm="Change this account’s access? Suspending revokes its active sessions."
                    />
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Pagination({
  total,
  filters,
  path,
}: {
  total: number;
  filters: AdminFilters;
  path: string;
}) {
  const pages = Math.max(1, Math.ceil(total / filters.pageSize));
  function href(page: number) {
    const q = new URLSearchParams(
      Object.entries({ ...filters, page })
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => [k, String(v)]),
    );
    return path + "?" + q;
  }
  return (
    <div className="ad-pagination">
      <span>
        {total.toLocaleString()} records · Page {filters.page} of {pages}
      </span>
      <div className="ad-actions">
        {filters.page > 1 && (
          <Link href={href(filters.page - 1)}>← Previous</Link>
        )}
        {filters.page < pages && (
          <Link href={href(filters.page + 1)}>Next →</Link>
        )}
      </div>
    </div>
  );
}
export const businessFields: Field[] = [
  { name: "name", label: "Business name", maxLength: 80 },
  {
    name: "businessType",
    label: "Business type",
    options: ["restaurant", "store"],
  },
  { name: "phone", label: "Phone", required: false, maxLength: 40 },
  { name: "address", label: "Address", required: false, maxLength: 240 },
];
export function CreateBusiness() {
  return (
    <section className="ad-card">
      <h2>Create a business</h2>
      <p className="ad-muted">
        A verified owner account is created securely. An existing verified owner
        keeps their current password.
      </p>
      <AdminForm
        payload={{ action: "create" }}
        fields={[
          ...businessFields,
          { name: "ownerName", label: "Owner name", maxLength: 80 },
          { name: "email", label: "Owner email", type: "email" },
          {
            name: "password",
            label: "Initial owner password (12+ characters)",
            type: "password",
          },
          {
            name: "kind",
            label: "Loyalty program",
            options: ["points", "stamps"],
          },
        ]}
        label="Create business"
      />
    </section>
  );
}
function localDate(v: unknown) {
  return v ? new Date(String(v)).toISOString().slice(0, 16) : "";
}
export function BusinessEditor({
  business,
  subscription,
}: {
  business: AdminRow;
  subscription?: AdminRow;
}) {
  const s = subscription;
  return (
    <>
      <div className="ad-two">
        <section className="ad-card">
          <h2>Business information</h2>
          <dl className="ad-details">
            {[
              "owner_name",
              "email",
              "employees",
              "created_at",
              "status",
              "deleted_at",
            ].map((c) => (
              <div style={{ display: "contents" }} key={c}>
                <dt>{c.replaceAll("_", " ")}</dt>
                <dd>
                  {c.endsWith("_at") ? date(business[c]) : value(business[c])}
                </dd>
              </div>
            ))}
          </dl>
          {!business.deleted_at && (
            <>
              <AdminForm
                payload={{ action: "edit", storeId: business.id }}
                fields={businessFields.map((f) => ({
                  ...f,
                  value: String(
                    business[
                      f.name === "businessType" ? "business_type" : f.name
                    ] ?? "",
                  ),
                }))}
              />
              <hr />
              <div className="ad-actions">
                <AdminForm
                  payload={{
                    action: "status",
                    storeId: business.id,
                    status:
                      business.status === "active" ? "suspended" : "active",
                  }}
                  label={
                    business.status === "active"
                      ? "Suspend account"
                      : "Activate account"
                  }
                  confirm="Change business access? Suspended businesses cannot perform operations."
                />
                <AdminForm
                  payload={{ action: "delete", storeId: business.id }}
                  label="Delete business"
                  confirm="Permanently close this business and revoke all memberships? It cannot be reactivated. Financial, operations, and audit records will be retained."
                />
              </div>
            </>
          )}
        </section>
        <section className="ad-card">
          <h2>Current subscription</h2>
          {s ? (
            <>
              <dl className="ad-details">
                {[
                  "plan",
                  "subscription_status",
                  "payment_status",
                  "activated_at",
                  "expires_at",
                  "price",
                  "currency",
                  "payment_due_at",
                  "balance",
                  "remaining_days",
                ].map((c) => (
                  <div style={{ display: "contents" }} key={c}>
                    <dt>{c.replaceAll("_", " ")}</dt>
                    <dd>{c.endsWith("_at") ? date(s[c]) : value(s[c])}</dd>
                  </div>
                ))}
              </dl>
              {!business.deleted_at && (
                <>
                  <h3>Update plan or renew</h3>
                  <p className="ad-muted">
                    Changing start or expiration opens a new billing cycle.
                    Prior payments and subscription snapshots remain in history.
                  </p>
                  <AdminForm
                    payload={{ action: "subscription", storeId: business.id }}
                    fields={[
                      {
                        name: "plan",
                        label: "Plan name",
                        value: value(s.plan),
                        maxLength: 80,
                      },
                      {
                        name: "status",
                        label: "State (expiration calculated)",
                        options: ["pending", "active"],
                        value: String(s.status),
                      },
                      {
                        name: "price",
                        label: "Cycle price",
                        type: "number",
                        min: 0,
                        step: "0.01",
                        value: Number(s.price),
                      },
                      {
                        name: "currency",
                        label: "Currency (ISO code)",
                        value: value(s.currency),
                        maxLength: 3,
                      },
                      {
                        name: "intervalMonths",
                        label: "Billing interval (months)",
                        type: "number",
                        min: 1,
                        max: 36,
                        value: Number(s.interval_months),
                      },
                      {
                        name: "startsAt",
                        label: "Start date (UTC)",
                        type: "datetime-local",
                        required: false,
                        value: localDate(s.activated_at),
                      },
                      {
                        name: "expiresAt",
                        label: "Expiration (UTC)",
                        type: "datetime-local",
                        required: false,
                        value: localDate(s.expires_at),
                      },
                      {
                        name: "dueAt",
                        label: "Payment due (required for paid plans)",
                        type: "datetime-local",
                        required: false,
                        value: localDate(s.payment_due_at),
                      },
                    ]}
                    label="Save subscription"
                    confirm="Save this plan and billing cycle? Date changes start a new cycle with a new payment balance."
                  />
                </>
              )}
            </>
          ) : (
            <p>No subscription recorded.</p>
          )}
        </section>
      </div>
      {s && !business.deleted_at && (
        <section className="ad-card">
          <h2>Record a received payment</h2>
          <p className="ad-muted">
            Record confirmed funds only. This does not charge a card. Payment
            references must be unique.
          </p>
          <AdminForm
            payload={{
              action: "payment",
              storeId: business.id,
              billingId: s.billing_id,
              currency: s.currency,
            }}
            fields={[
              {
                name: "amount",
                label: `Amount (${s.currency})`,
                type: "number",
                min: 0.01,
                step: "0.01",
              },
              {
                name: "reference",
                label: "Receipt / transfer reference",
                maxLength: 160,
              },
              {
                name: "paidAt",
                label: "Received at (UTC)",
                type: "datetime-local",
                value: localDate(new Date().toISOString()),
              },
            ]}
            label="Record payment"
            confirm="Confirm that this payment has been received? It becomes a permanent financial record."
          />
        </section>
      )}
    </>
  );
}
export function Settings({ email }: { email: string }) {
  return (
    <div className="ad-two">
      <section className="ad-card">
        <h2>Administrator security</h2>
        <p>Signed in as {email}</p>
        <PasswordSettings />
      </section>
      <section className="ad-card">
        <h2>Platform configuration</h2>
        <p>
          Authentication, email delivery, and database connections are managed
          through server environment configuration.
        </p>
        <p className="ad-muted">
          Sessions use HTTP-only cookies. Administrator access is checked on the
          server and in database functions. Reports use UTC dates. Money is
          reported separately for each currency.
        </p>
        <Link className="ad-subtle" href="/admin/accounts">
          Manage user accounts →
        </Link>
      </section>
    </div>
  );
}
export function BarChart({
  title,
  rows,
  field,
}: {
  title: string;
  rows: AdminRow[];
  field: string;
}) {
  const max = Math.max(1, ...rows.map((r) => Number(r[field])));
  return (
    <section className="ad-card">
      <h2>{title}</h2>
      {rows.some((r) => Number(r[field]) > 0) ? (
        <>
          <div
            className="ad-chart"
            role="img"
            aria-label={
              title +
              ": " +
              rows
                .map(
                  (r) => `${r.day ?? r.month} ${r.currency ?? ""}: ${r[field]}`,
                )
                .join(", ")
            }
          >
            {rows.map((r, i) => (
              <div
                key={i}
                style={{
                  height: `${(Number(r[field]) / max) * 100}%`,
                }}
                title={`${r.day ?? r.month} ${r.currency ?? ""}: ${r[field]}`}
              />
            ))}
          </div>
          <div className="ad-chart-labels">
            <span>{value(rows[0]?.day ?? rows[0]?.month)}</span>
            <span>{value(rows.at(-1)?.day ?? rows.at(-1)?.month)}</span>
          </div>
          <details className="ad-muted">
            <summary>View chart data</summary>
            {rows.map((r, i) => (
              <div key={i}>
                {value(r.day ?? r.month)} {value(r.currency ?? "")} ·{" "}
                {value(r[field])}
              </div>
            ))}
          </details>
        </>
      ) : (
        <div className="ad-chart-empty">No recorded data in this period</div>
      )}
    </section>
  );
}
export function Distribution({
  title,
  rows,
}: {
  title: string;
  rows: AdminRow[];
}) {
  const total = rows.reduce((sum, r) => sum + Number(r.value), 0);
  return (
    <section className="ad-card">
      <h2>{title}</h2>
      {total ? (
        rows.map((r) => (
          <div className="ad-bar-row" key={String(r.label)}>
            <span>{value(r.label)}</span>
            <div className="ad-bar-track">
              <span style={{ width: `${(Number(r.value) / total) * 100}%` }} />
            </div>
            <strong>{value(r.value)}</strong>
          </div>
        ))
      ) : (
        <div className="ad-empty">No records yet</div>
      )}
    </section>
  );
}
