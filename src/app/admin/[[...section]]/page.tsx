import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireAdmin, records, dashboard } from "@/server/admin-data";
import { filtersSchema, dataset } from "@/modules/accounts/admin";
import {
  AdminShell,
  Heading,
  Stats,
  Exports,
  Filters,
  DataTable,
  Pagination,
  CreateBusiness,
  BusinessEditor,
  Settings,
  BarChart,
  Distribution,
} from "@/components/admin-view";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ section?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAdmin();
  const parts = (await params).section ?? [];
  const section = parts[0] ?? "";
  const query = await searchParams;
  const raw = Object.fromEntries(
    Object.entries(query).filter(([, v]) => typeof v === "string"),
  );
  const parsed = filtersSchema.safeParse(raw);
  if (!parsed.success)
    return (
      <AdminShell active={section} email={user.email}>
        <Heading
          title="Invalid filters"
          description={parsed.error.issues.map((v) => v.message).join(" ")}
        />
        <Link href={"/admin/" + section}>Clear filters</Link>
      </AdminShell>
    );
  const filters = parsed.data;
  if (parts.length > 2) notFound();
  if (parts[1]) {
    if (!["businesses", "subscriptions"].includes(section)) notFound();
    if (parts[1] === "new" && section === "businesses")
      return (
        <AdminShell active={section} email={user.email}>
          <Heading
            title="Create a business"
            description="Set up a restaurant or commercial store and its owner account."
          />
          <CreateBusiness />
        </AdminShell>
      );
    if (!z.uuid().safeParse(parts[1]).success) notFound();
    const scope = filtersSchema.parse({ storeId: parts[1], pageSize: 20 });
    const business = (await records(user.id, "businesses", scope)).rows[0];
    if (!business) notFound();
    const sub = (await records(user.id, "subscriptions", scope)).rows[0];
    const employees = await records(user.id, "employees", scope);
    const payments = await records(user.id, "payments", scope);
    const activity = await records(user.id, "activity", scope);
    const operations = await records(user.id, "operations", scope);
    return (
      <AdminShell active={section} email={user.email}>
        <Heading
          title={String(business.name)}
          description="Business details, people, subscription history, and operations."
        >
          <Link className="ad-subtle" href="/admin/businesses">
            ← All businesses
          </Link>
        </Heading>
        <BusinessEditor business={business} subscription={sub} />
        {(
          [
            ["employees", "Registered employees", employees],
            ["payments", "Payment history", payments],
            ["operations", "Recent operations", operations],
            ["activity", "Activity & subscription history", activity],
          ] as const
        ).map(([kind, title, result]) => (
          <section className="ad-card" key={kind}>
            <div className="ad-heading">
              <div>
                <h2>{title}</h2>
                <p className="ad-muted">
                  Latest {result.rows.length} of {result.total} records
                </p>
              </div>
              <Link
                className="ad-subtle"
                href={"/admin/" + kind + "?storeId=" + business.id}
              >
                View complete history →
              </Link>
            </div>
            <DataTable kind={kind} rows={result.rows} />
          </section>
        ))}
      </AdminShell>
    );
  }
  if (!section) {
    const to = filters.to ?? new Date().toISOString().slice(0, 10);
    const from =
      filters.from ??
      new Date(Date.parse(to) - 29 * 86400000).toISOString().slice(0, 10);
    if (
      Date.parse(to) < Date.parse(from) ||
      Date.parse(to) - Date.parse(from) > 366 * 86400000
    )
      return (
        <AdminShell active="" email={user.email}>
          <Heading
            title="Choose a shorter date range"
            description="Charts support a maximum of 366 days."
          />
          <Link href="/admin">Reset date range</Link>
        </AdminShell>
      );
    const data = await dashboard(user.id, from, to);
    const scoped = { ...filters, from, to };
    return (
      <AdminShell active="" email={user.email}>
        <Heading
          title="Platform overview"
          description="A clear view of your businesses, subscriptions, and growth."
        >
          <Exports kind="dashboard" filters={scoped} />
        </Heading>
        <div className="ad-actions">
          {[7, 30, 90].map((days) => (
            <Link
              key={days}
              href={
                "/admin?from=" +
                new Date(Date.parse(to) - (days - 1) * 86400000)
                  .toISOString()
                  .slice(0, 10) +
                "&to=" +
                to
              }
            >
              {days} days
            </Link>
          ))}
        </div>
        <form className="ad-filters">
          <label>
            From (UTC)
            <input type="date" name="from" defaultValue={from} required />
          </label>
          <label>
            Through (UTC)
            <input type="date" name="to" defaultValue={to} required />
          </label>
          <button>Update period</button>
        </form>
        <p className="ad-muted">
          Cards show current platform totals. Registration, growth, and revenue
          charts use {from} through {to} (UTC).
        </p>
        <div className="ad-two">
          <BarChart
            title="New business registrations"
            rows={data.daily}
            field="registrations"
          />
          <BarChart
            title="Cumulative business growth"
            rows={data.daily}
            field="growth"
          />
        </div>
        <Stats counts={data.counts} />
        <div className="ad-grid">
          {data.currencies.map((c) => (
            <div key={String(c.currency)} className="ad-stat">
              <span>MRR · {String(c.currency)}</span>
              <strong>
                {Number(c.mrr).toLocaleString(undefined, {
                  maximumFractionDigits: 2,
                })}
              </strong>
              <small className="ad-muted">
                Collected all time: {Number(c.collected).toLocaleString()}
              </small>
            </div>
          ))}
        </div>
        <div className="ad-two">
          <Distribution
            title="Business account status"
            rows={["Active businesses", "Suspended businesses"].map((k) => ({
              label: k,
              value: data.counts[k],
            }))}
          />
          <Distribution title="Subscription status" rows={data.distribution} />
          <Distribution title="Payment status" rows={data.payments} />
          <BarChart
            title="Monthly collected revenue · by currency"
            rows={data.revenue}
            field="revenue"
          />
        </div>
        <p className="ad-muted">
          MRR uses active plan prices divided by billing months. Free trials
          contribute zero. Revenue uses recorded receipts; no payment gateway is
          connected.
        </p>
      </AdminShell>
    );
  }
  if (section === "settings")
    return (
      <AdminShell active={section} email={user.email}>
        <Heading
          title="Settings"
          description="Manage administrator security and platform access."
        />
        <Settings email={user.email} />
      </AdminShell>
    );
  if (section === "reports")
    return (
      <AdminShell active={section} email={user.email}>
        <Heading
          title="Reports & exports"
          description="Share platform data as CSV, Excel, or PDF. Reports include generation time and selected filters."
        />
        <section className="ad-card">
          <h2>Generate report</h2>
          <p className="ad-muted">
            Up to 50,000 records per export. Narrow the date range for larger
            datasets. Dates use UTC. Business and employee dates refer to
            registration; payment dates refer to receipt.
          </p>
          <form action="/api/admin/export" className="ad-report">
            <label>
              Report
              <select name="dataset">
                {[
                  "businesses",
                  "employees",
                  "subscriptions",
                  "payments",
                  "activity",
                  "dashboard",
                ].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Format
              <select name="format">
                {["csv", "xlsx", "pdf"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            <label>
              Scope
              <select name="scope">
                <option value="filtered">Selected filters</option>
                <option value="all">All records</option>
              </select>
            </label>
            <label>
              Search
              <input name="q" maxLength={160} />
            </label>
            <label>
              Status / action
              <input name="status" maxLength={60} />
            </label>
            <label>
              Payment status
              <select name="payment">
                {["", "paid", "unpaid", "partial", "free", "overdue"].map(
                  (v) => (
                    <option key={v} value={v}>
                      {v || "All"}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label>
              From
              <input name="from" type="date" />
            </label>
            <label>
              Through
              <input name="to" type="date" />
            </label>
            <button>Download report ↓</button>
          </form>
        </section>
        <div className="ad-two">
          {[
            "businesses",
            "employees",
            "subscriptions",
            "payments",
            "activity",
          ].map((kind) => (
            <section key={kind} className="ad-card">
              <h2 style={{ textTransform: "capitalize" }}>{kind}</h2>
              <p>Export all records or apply filters on the management page.</p>
              <Exports kind={kind} filters={filtersSchema.parse({})} />
              <p>
                <Link href={"/admin/" + kind}>Open {kind} →</Link>
              </p>
            </section>
          ))}
        </div>
      </AdminShell>
    );
  const kind = dataset.safeParse(section);
  if (!kind.success) notFound();
  const result = await records(user.id, kind.data, filters);
  const titles: Record<string, string> = {
    businesses: "Businesses",
    employees: "Employees",
    subscriptions: "Subscriptions",
    payments: "Payments",
    activity: "Activity logs",
    accounts: "User accounts",
    operations: "Operations",
  };
  const descriptions: Record<string, string> = {
    businesses: "Manage every restaurant and store on your platform.",
    employees: "Monitor employee accounts and their associated businesses.",
    subscriptions:
      "Track plans, expiration, and payment obligations separately.",
    payments: "Confirmed payment receipts across all billing cycles.",
    activity: "An auditable history of platform actions and changes.",
    accounts: "Manage account access across the platform.",
    operations: "Recorded loyalty transactions across your businesses.",
  };
  let subscriptionStats: Awaited<ReturnType<typeof dashboard>> | undefined;
  if (section === "subscriptions")
    subscriptionStats = await dashboard(
      user.id,
      new Date().toISOString().slice(0, 10),
      new Date().toISOString().slice(0, 10),
    );
  return (
    <AdminShell active={section} email={user.email}>
      <Heading title={titles[section]} description={descriptions[section]}>
        <div className="ad-actions">
          {section === "businesses" && (
            <Link className="ad-button" href="/admin/businesses/new">
              + New business
            </Link>
          )}
          {!["accounts", "operations"].includes(section) && (
            <Exports kind={section} filters={filters} />
          )}
        </div>
      </Heading>
      {subscriptionStats && (
        <>
          <Stats
            counts={Object.fromEntries(
              Object.entries(subscriptionStats.counts).filter(([k]) =>
                k.toLowerCase().includes("subscription"),
              ),
            )}
          />
          <p className="ad-muted">
            Collected revenue (all time):{" "}
            {subscriptionStats.currencies
              .map(
                (c) => `${c.currency} ${Number(c.collected).toLocaleString()}`,
              )
              .join(" · ") || "No recorded payments"}
            . Overview totals are independent of table filters.
          </p>
        </>
      )}
      <section className="ad-card">
        <Filters kind={section} filters={filters} />
        <DataTable kind={kind.data} rows={result.rows} />
        <Pagination
          total={result.total}
          filters={filters}
          path={"/admin/" + section}
        />
      </section>
    </AdminShell>
  );
}
