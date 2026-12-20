import Link from "next/link";
import { BrandImage } from "./brand";
import { RestaurantFrame, RestaurantSidebarToggle } from "./restaurant-frame";
import { restaurantTheme } from "@/lib/restaurant-theme";
import { RestaurantSettingsForm } from "./restaurant-settings-form";
import Image from "next/image";
import QRCode from "qrcode";
import { readAuthEnvironment } from "@/server/auth/environment";
import { text, type Language, type TextKey } from "@/lib/restaurant-i18n";
import {
  RestaurantForm,
  RestaurantLogout,
  RestaurantPassword,
  QrScanner,
  TrialButton,
  type RestaurantField,
} from "./restaurant-controls";
import { restaurantSettingsFields } from "./restaurant-settings-fields";
import type { RestaurantRecord } from "@/server/restaurant-workspace";
import { testSubscriptionsEnabled } from "@/server/business";
import { requireUser } from "@/server/auth/session";
import { withIdentityTransaction } from "@/server/db";
import { customerPath } from "@/modules/customers/portal";
import { RestaurantCustomerLink } from "./restaurant-customer-link";
import { UiIcon, type IconName } from "./ui-icon";

const links: [string, TextKey, IconName][] = [
  ["", "dashboard", "dashboard"],
  ["employees", "employees", "users"],
  ["customers", "customers", "search"],
  ["rewards", "rewards", "rewards"],
  ["activity", "activity", "activity"],
  ["settings", "settings", "settings"],
];
export function RestaurantShell({
  store,
  lang,
  section,
  children,
}: {
  store: RestaurantRecord;
  lang: Language;
  section: string;
  children: React.ReactNode;
}) {
  const owner = store.role === "owner";
  const permissions = store.permissions as string[];
  const base = "/restaurant/" + store.id;
  return (
    <div className="rw-root rw-tenant-theme" style={restaurantTheme(store)} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
      <RestaurantFrame lang={lang} sidebar={<>
          <Link className="rw-brand" href={base + "?lang=" + lang}>
            <BrandImage />
          </Link>
          <small>{text(lang, "workspace")}</small>
          <nav aria-label={text(lang, "workspace")}>
            {links
              .filter(
                ([path]) =>
                  owner ||
                  ["", "customers"].includes(path) ||
                  (path === "activity" && permissions.includes("history")),
              )
              .map(([path, key, icon]) => (
                <Link
                  key={path}
                  href={base + (path ? "/" + path : "") + "?lang=" + lang}
                  aria-current={path === section ? "page" : undefined}
                >
                  <span aria-hidden="true"><UiIcon name={icon}/></span>
                  {text(lang, key)}
                </Link>
              ))}
          </nav>
          <div className="rw-sidebar-bottom">
            <strong>{String(store.name)}</strong>
            <Link href={`${customerPath(String(store.slug))}?lang=${lang}`}>{lang === "en" ? "Customer portal" : "بوابة العملاء"}</Link>
            <Link href="/dashboard">Lyora / {text(lang, "workspace")}</Link>
            <RestaurantLogout lang={lang} />
          </div>
        </>}>
        <main className="rw-main">
          <header className="rw-topbar">
            <div className="rw-topbar-location">
              <RestaurantSidebarToggle />
              <div><span>{text(lang, "workspace")}</span><strong>{text(lang, links.find(([path]) => path === section)?.[1] ?? "dashboard")}</strong></div>
            </div>
            <div className="rw-topbar-tools">
              <Link
                className="rw-language-switch"
                href={`?lang=${lang === "ar" ? "en" : "ar"}`}
                hrefLang={lang === "ar" ? "en" : "ar"}
                lang={lang === "ar" ? "en" : "ar"}
                aria-label={lang === "ar" ? "Switch to English" : "التبديل إلى العربية"}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/></svg>
                {lang === "ar" ? "English" : "العربية"}
              </Link>
              <div className="rw-topbar-identity">
                <span className="rw-topbar-avatar" aria-hidden="true">{Array.from(String(store.name))[0]}</span>
                <div><strong title={String(store.name)}>{String(store.name)}</strong><span>
                {store.role === "owner"
                  ? lang === "ar"
                    ? "المالك"
                    : "Owner"
                  : lang === "ar"
                    ? "موظف"
                    : "Employee"}
                </span></div>
              </div>
            </div>
          </header>
          <div className="rw-content">
            {!store.subscription_active && (
              <section className="rw-subscription">
                <div>
                  <strong>{text(lang, "subscription")}</strong>
                  <p>{text(lang, "inactiveSubscription")}</p>
                </div>
                {owner && testSubscriptionsEnabled() && (
                  <TrialButton storeId={String(store.id)} lang={lang} />
                )}
              </section>
            )}
            {children}
          </div>
        </main>
      </RestaurantFrame>
    </div>
  );
}
export function RestaurantHeading({
  lang,
  title,
  description,
  children,
}: {
  lang: Language;
  title: TextKey;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="rw-heading">
      <div>
        <p className="rw-eyebrow">{text(lang, "workspace")}</p>
        <h1>{text(lang, title)}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}
export function formatUnits(v: unknown, lang: Language) {
  try {
    return BigInt(String(v ?? 0)).toLocaleString(lang);
  } catch {
    return String(v ?? "0");
  }
}
export function when(v: unknown, lang: Language, zone = "Africa/Cairo") {
  return v
    ? new Date(String(v)).toLocaleString(lang === "ar" ? "ar-EG" : "en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: zone,
      })
    : "—";
}
export function RestaurantStats({
  counts,
  top,
  lang,
}: {
  counts: Record<string, number | string>;
  top: RestaurantRecord | null;
  lang: Language;
}) {
  const list: [string, TextKey][] = [
    ["customers", "customersTotal"],
    ["customersToday", "customersToday"],
    ["redemptions", "redemptions"],
  ];
  return (
    <>
      <div className="rw-stats">
        {list.map(([key, label]) => (
          <article key={key}>
            <span>{text(lang, label)}</span>
            <strong>{formatUnits(counts[key], lang)}</strong>
          </article>
        ))}
        <article>
          <span>{text(lang, "topCustomer")}</span>
          <strong className="rw-top-customer">
            {String(top?.name ?? "—")}
          </strong>
          <small>{formatUnits(top?.earned, lang)}</small>
        </article>
      </div>
      <RestaurantCharts counts={counts} lang={lang} />
    </>
  );
}
function RestaurantCharts({ counts, lang }: { counts: Record<string, number | string>; lang: Language }) {
  const ar = lang === "ar";
  const units = [
    { key: "earnedToday", label: "earnedToday" as const, color: "var(--brand-royal)", short: ar ? "المضافة" : "Added" },
    { key: "redeemedToday", label: "redeemedToday" as const, color: "var(--brand-chart-2, #622e91)", short: ar ? "المستبدلة" : "Redeemed" },
    { key: "deductedToday", label: "deductedToday" as const, color: "var(--brand-chart-3, #dcd1eb)", short: ar ? "المخصومة" : "Deducted" },
  ];
  const number = (key: string) => Math.max(0, Number(counts[key] ?? 0));
  const max = Math.max(1, ...units.map(item => number(item.key)));
  const axisMax = Math.max(4, Math.ceil(max / 4) * 4);
  const axis = new Intl.NumberFormat(ar ? "ar-EG" : "en-GB", { notation: axisMax >= 10000 ? "compact" : "standard", maximumFractionDigits: 1 });
  const active = number("activeEmployees");
  const inactive = number("inactiveEmployees");
  const total = active + inactive;
  const activePercent = total ? active / total * 100 : 0;
  return <div className="rw-analytics">
    <section className="rw-card rw-units-chart" aria-labelledby="loyalty-chart-title">
      <header className="rw-chart-heading"><div><h2 id="loyalty-chart-title">{ar ? "حركة الولاء اليوم" : "Today's loyalty activity"}</h2><p>{ar ? "مقارنة الوحدات المضافة والمستبدلة والمخصومة" : "Compare added, redeemed, and deducted units"}</p></div><span className="rw-badge">{ar ? "اليوم" : "Today"}</span></header>
      <div className="rw-towers" role="img" aria-label={units.map(item => `${text(lang, item.label)}: ${formatUnits(counts[item.key], lang)}`).join(". ")}>
        <div className="rw-chart-axis" aria-hidden="true">{[1, .75, .5, .25, 0].map(fraction => <span key={fraction}>{axis.format(axisMax * fraction)}</span>)}</div>
        <div className="rw-tower-plot" aria-hidden="true">{units.map(item => <div className="rw-tower-column" key={item.key}>
          <strong>{formatUnits(counts[item.key], lang)}</strong>
          <div className="rw-tower-track"><div className="rw-tower" style={{ height: `${number(item.key) / axisMax * 100}%`, background: item.color }} /></div>
          <span>{item.short}</span>
        </div>)}</div>
      </div>
      {!units.some(item => number(item.key) > 0) && <p className="rw-chart-note">{ar ? "لا توجد حركة ولاء اليوم حتى الآن." : "No loyalty activity recorded today yet."}</p>}
    </section>
    <section className="rw-card rw-team-chart" aria-labelledby="team-chart-title">
      <header className="rw-chart-heading"><div><h2 id="team-chart-title">{ar ? "حالة الموظفين" : "Employee status"}</h2><p>{ar ? "توزيع فريق العمل حسب الحالة" : "Your team by account status"}</p></div></header>
      <div className="rw-disc-wrap">
        <svg viewBox="0 0 160 160" className="rw-disc" role="img" aria-label={`${text(lang, "activeEmployees")}: ${formatUnits(counts.activeEmployees, lang)}. ${text(lang, "inactiveEmployees")}: ${formatUnits(counts.inactiveEmployees, lang)}`}>
          <circle cx="80" cy="80" r="64" fill="none" stroke="var(--brand-tint)" strokeWidth="20" />
          {total > 0 && <>
            <circle cx="80" cy="80" r="64" fill="none" stroke="var(--brand-chart-2, #dcd1eb)" strokeWidth="20" />
            <circle cx="80" cy="80" r="64" fill="none" stroke="var(--brand-royal)" strokeWidth="20" pathLength="100" strokeDasharray={`${activePercent} ${100 - activePercent}`} transform="rotate(-90 80 80)" />
          </>}
        </svg>
        <div className="rw-disc-center"><strong>{formatUnits(counts.employees, lang)}</strong><span>{text(lang, "employeesTotal")}</span></div>
      </div>
      <ul className="rw-chart-legend">{[{ key: "activeEmployees", label: "activeEmployees" as const, color: "var(--brand-royal)" }, { key: "inactiveEmployees", label: "inactiveEmployees" as const, color: "var(--brand-chart-2, #dcd1eb)" }].map(item => <li key={item.key}><span className="rw-chart-key" style={{ background: item.color }} /><span>{text(lang, item.label)}</span><strong>{formatUnits(counts[item.key], lang)}</strong><small>{total ? Math.round(number(item.key) / total * 100) : 0}%</small></li>)}</ul>
      {!total && <p className="rw-chart-note">{ar ? "لم تتم إضافة موظفين بعد." : "No employees added yet."}</p>}
    </section>
  </div>;
}
export function CustomerSearch({
  storeId,
  lang,
  q,
}: {
  storeId: string;
  lang: Language;
  q: string;
}) {
  return (
    <div className="rw-search-bar">
      <form action={`/restaurant/${storeId}/customers`}>
        <input name="lang" type="hidden" value={lang} />
        <label className="rw-grow">
          {text(lang, "search")}
          <input
            aria-label={text(lang, "search")}
            name="q"
            defaultValue={q}
            maxLength={160}
            placeholder="+20… / ID"
          />
        </label>
        <button>{text(lang, "searchButton")}</button>
        <Link
          className="rw-secondary"
          href={`/restaurant/${storeId}/customers?lang=${lang}`}
        >
          {text(lang, "clear")}
        </Link>
      </form>
      <QrScanner storeId={storeId} lang={lang} />
    </div>
  );
}
export function Empty({ lang }: { lang: Language }) {
  return <p className="rw-empty">{text(lang, "noRecords")}</p>;
}
export function CustomerTable({
  rows,
  storeId,
  lang,
}: {
  rows: RestaurantRecord[];
  storeId: string;
  lang: Language;
}) {
  return rows.length ? (
    <div className="rw-table-wrap rw-customer-table">
      <table>
        <thead>
          <tr>
            {(["name", "phone", "balance"] as TextKey[]).map((k) => (
              <th key={k}>{text(lang, k)}</th>
            ))}
            <th><span className="rw-visually-hidden">{text(lang, "details")}</span></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((c) => (
            <tr key={String(c.id)}>
              <td className="rw-customer-name-cell">
                <div className="rw-customer-person">
                <span className="rw-employee-avatar" aria-hidden="true">{Array.from(String(c.name))[0]}</span>
                <div>
                <Link
                  href={`/restaurant/${storeId}/customers/${c.id}?lang=${lang}`}
                >
                  <strong>{String(c.name)}</strong>
                </Link>
                <small title={String(c.id)}>ID · {String(c.id).slice(0, 8)}</small>
                </div></div>
              </td>
              <td className="rw-customer-phone" data-label={text(lang, "phone")}><span dir="ltr">{String(c.phone ?? "—")}</span></td>
              <td className="rw-customer-balance" data-label={text(lang, "balance")}>
                <strong className="rw-balance-pill">{formatUnits(c.balance, lang)}</strong>
              </td>
              <td className="rw-customer-details-cell">
                <Link
                  className="rw-customer-details-link"
                  href={`/restaurant/${storeId}/customers/${c.id}?lang=${lang}`}
                >
                  {text(lang, "details")} <span aria-hidden="true">{lang === "ar" ? "←" : "→"}</span>
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <div className="rw-directory-empty"><span className="rw-team-empty-symbol" aria-hidden="true"><UiIcon name="search" size={38}/></span><h3>{lang === "ar" ? "لا يوجد عملاء مطابقون" : "No customers found"}</h3><p>{lang === "ar" ? "جرب رقم هاتف آخر أو أضف عميلًا جديدًا." : "Try another phone number or register a new customer."}</p></div>
  );
}
export function PageLinks({
  page,
  total,
  lang,
  q = "",
  pageParameter = "page",
}: {
  page: number;
  total: number;
  lang: Language;
  q?: string;
  pageParameter?: string;
}) {
  return (
    <div className="rw-pagination">
      <small>
        {formatUnits(total, lang)} · {page} /{" "}
        {Math.max(1, Math.ceil(total / 20))}
      </small>
      <div className="rw-actions">
        {page > 1 && (
          <Link
            href={`?lang=${lang}&q=${encodeURIComponent(q)}&${pageParameter}=${page - 1}`}
          >
            {text(lang, "previous")}
          </Link>
        )}
        {page * 20 < total && (
          <Link
            href={`?lang=${lang}&q=${encodeURIComponent(q)}&${pageParameter}=${page + 1}`}
          >
            {text(lang, "next")}
          </Link>
        )}
      </div>
    </div>
  );
}
export function EmployeeFields({
  row,
  lang,
}: {
  row?: RestaurantRecord;
  lang: Language;
}): RestaurantField[] {
  return [
    { name: "name", label: "name", value: String(row?.name ?? "") },
    {
      name: "phone",
      label: "phone",
      value: String(row?.phone ?? ""),
      required: false,
    },
    {
      name: "email",
      label: "email",
      type: "email",
      value: String(row?.email ?? ""),
      disabled: Boolean(row),
    },
    ...(!row
      ? [{ name: "password", label: "password" as TextKey, type: "password" }]
      : []),
    {
      name: "active",
      label: "status",
      value: row?.disabled_at ? "false" : "true",
      options: [
        { value: "true", label: text(lang, "active") },
        { value: "false", label: text(lang, "inactive") },
      ],
    },
  ];
}
export function EmployeeManager({
  storeId,
  rows,
  lang,
}: {
  storeId: string;
  rows: RestaurantRecord[];
  lang: Language;
}) {
  const ar = lang === "ar";
  return (
    <div className="rw-employees">
      <section className="rw-card rw-employee-create">
        <header className="rw-employee-header">
          <span className="rw-team-icon" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M19 8v6m-3-3h6"/></svg></span>
          <div><h2>{text(lang, "addEmployee")}</h2><p>{ar ? "أضف فردًا لفريقك وحدد صلاحياته." : "Invite a team member and choose their access."}</p></div>
        </header>
        <p className="rw-muted">{text(lang, "staffHelp")}</p>
        <RestaurantForm
          storeId={storeId}
          action="employee"
          fields={EmployeeFields({ lang })}
          permissions={["customers", "earn", "deduct", "redeem", "history"]}
          label="addEmployee"
          lang={lang}
        />
      </section>
      <section className="rw-card rw-team-list">
      <header className="rw-employee-header"><div><h2>{ar ? "فريق العمل" : "Your team"}</h2><p>{ar ? "إدارة حسابات الموظفين وصلاحياتهم" : "Manage employee accounts and permissions"}</p></div>{rows.length > 0 && <span className="rw-badge">{formatUnits(rows.length, lang)}</span>}</header>
      {rows.length ? (
        rows.map((r) => (
          <div
            className="rw-employee-row"
            key={String(r.id) + String(r.disabled_at)}
          >
            <details>
              <summary>
                <span className="rw-employee-avatar" aria-hidden="true">{Array.from(String(r.name))[0]}</span>
                <span className="rw-employee-identity"><strong>{String(r.name)}</strong><small dir="ltr">{String(r.email)}</small></span>
                <span className={`rw-badge rw-employee-status ${r.disabled_at || r.account_disabled_at ? "is-inactive" : "is-active"}`}>
                  {text(
                    lang,
                    r.disabled_at || r.account_disabled_at
                      ? "inactive"
                      : "active",
                  )}
                </span>
                <span className="rw-employee-expand" aria-hidden="true">⌄</span>
              </summary>
              <RestaurantForm
                storeId={storeId}
                action="employee"
                fixed={{ userId: r.id }}
                fields={EmployeeFields({ row: r, lang })}
                permissions={r.permissions as string[]}
                label="save"
                lang={lang}
              />
            </details>
          </div>
        ))
      ) : (
        <div className="rw-team-empty"><span className="rw-team-empty-symbol" aria-hidden="true"><svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M17 5a3 3 0 0 1 0 6M19 14a5 5 0 0 1 2 4v3"/></svg></span><h3>{ar ? "ابدأ ببناء فريقك" : "Build your team"}</h3><p>{ar ? "سيظهر الموظفون هنا بعد إضافتهم. يمكنك تحديث بياناتهم وصلاحياتهم في أي وقت." : "Your employees will appear here. Update their details and access whenever you need."}</p><span className="rw-badge">{ar ? "لا يوجد موظفون بعد" : "No employees yet"}</span></div>
      )}
      </section>
    </div>
  );
}
export function RewardManager({
  storeId,
  rows,
  lang,
}: {
  storeId: string;
  rows: RestaurantRecord[];
  lang: Language;
}) {
  const fields = (r?: RestaurantRecord): RestaurantField[] => [
    { name: "name", label: "rewardName", value: String(r?.name ?? "") },
    { name: "description", label: "rewardDescription", value: String(r?.description ?? ""), required: false },
    {
      name: "cost",
      label: "cost",
      type: "number",
      min: 1,
      max: 1000000,
      value: String(r?.cost ?? ""),
    },
    {
      name: "image",
      label: "rewardImage",
      type: "image",
      value: String(r?.image_data ?? ""),
    },
    {
      name: "active",
      label: "status",
      value: r?.enabled === false ? "false" : "true",
      options: [
        { value: "true", label: text(lang, "active") },
        { value: "false", label: text(lang, "inactive") },
      ],
    },
  ];
  return (
    <>
      <section className="rw-card">
        <h2>{text(lang, "createReward")}</h2>
        <RestaurantForm
          storeId={storeId}
          action="reward"
          fields={fields()}
          label="createReward"
          lang={lang}
        />
      </section>
      <div className="rw-two">
        {rows.map((r) => (
          <section className="rw-card" key={String(r.id)}>
            {r.image_data ? (
              <Image
                src={String(r.image_data)}
                alt={String(r.name)}
                width={100}
                height={100}
                unoptimized
              />
            ) : null}
            <h2>{String(r.name)}</h2>
            <p>
              {formatUnits(r.cost, lang)} · {text(lang, "redemptions")}:{" "}
              {formatUnits(r.redemptions, lang)}
            </p>
            <RestaurantForm
              storeId={storeId}
              action="reward"
              fixed={{ rewardId: r.id }}
              fields={fields(r)}
              label="save"
              lang={lang}
            />
            <hr />
            <RestaurantForm
              storeId={storeId}
              action="delete_reward"
              fixed={{ rewardId: r.id }}
              label="deleteReward"
              confirm="confirmDelete"
              lang={lang}
            />
          </section>
        ))}
      </div>
    </>
  );
}
export function TransactionTable({
  rows,
  lang,
  zone,
}: {
  rows: RestaurantRecord[];
  lang: Language;
  zone: string;
}) {
  return rows.length ? (
    <div className="rw-table-wrap">
      <table>
        <thead>
          <tr>
            {(
              ["name", "type", "units", "reward", "actor", "date"] as TextKey[]
            ).map((k) => (
              <th key={k}>{text(lang, k)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r.id)}>
              <td>{String(r.customer)}</td>
              <td>
                {text(
                  lang,
                  r.kind === "earn"
                    ? "earn"
                    : r.kind === "redeem"
                      ? "redeem"
                      : "deduct",
                )}
                <small>{String(r.note ?? "")}</small>
              </td>
              <td dir="ltr">{formatUnits(r.amount, lang)}</td>
              <td>{String(r.reward ?? "—")}</td>
              <td>{String(r.actor ?? "—")}</td>
              <td>{when(r.created_at, lang, zone)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty lang={lang} />
  );
}
export function ActivityList({
  rows,
  lang,
  zone,
}: {
  rows: RestaurantRecord[];
  lang: Language;
  zone: string;
}) {
  return rows.length ? (
    <div className="rw-activity">
      {rows.map((r) => (
        <details key={String(r.id)}>
          <summary>
            <strong>{activityTitle(r, lang)}</strong>
            <span>
              {String(r.actor)} · {when(r.created_at, lang, zone)}
            </span>
          </summary>
          <ActivityDetails details={r.details} lang={lang} />
        </details>
      ))}
    </div>
  ) : (
    <Empty lang={lang} />
  );
}
function activityTitle(row: RestaurantRecord, lang: Language) {
  const details = (row.details ?? {}) as { record?: Record<string, unknown> };
  const record = details.record ?? {};
  if (row.action === "loyalty_entries.insert")
    return text(
      lang,
      record.kind === "earn"
        ? "earn"
        : record.kind === "redeem"
          ? "redeem"
          : "deduct",
    );
  const titles: Record<string, TextKey> = {
    "stores.insert": "register",
    "stores.update": "settingsUpdated",
    "customers.insert": "newCustomer",
    "store_memberships.insert": "addEmployee",
    "store_memberships.update": "employeeUpdated",
    "rewards.insert": "createReward",
    "rewards.update": "rewardUpdated",
    "store_subscriptions.update": "subscriptionUpdated",
    create_restaurant: "register",
  };
  return text(lang, titles[String(row.action)] ?? "restaurantActivity");
}
function ActivityDetails({
  details,
  lang,
}: {
  details: unknown;
  lang: Language;
}) {
  const d = (details ?? {}) as {
    record?: RestaurantRecord;
    previous?: RestaurantRecord;
  };
  const r = d.record ?? (details as RestaurantRecord) ?? {};
  const fields: Record<string, TextKey> = {
    name: "name",
    display_name: "name",
    employee_name: "name",
    employee_phone: "phone",
    phone: "phone",
    amount: "units",
    note: "reason",
    status: "status",
    cost: "cost",
    primary_color: "primaryColor",
    secondary_color: "secondaryColor",
    earning_mode: "earningMode",
    earn_units: "earnUnits",
    spend_amount: "spendAmount",
    timezone: "timezone",
  };
  return (
    <dl className="rw-log-details">
      {Object.entries(fields)
        .filter(([key]) => r[key] != null)
        .map(([key, label]) => (
          <div key={key}>
            <dt>{text(lang, label)}</dt>
            <dd>
              {d.previous?.[key] != null && d.previous[key] !== r[key]
                ? `${d.previous[key]} → `
                : ""}
              {String(r[key])}
            </dd>
          </div>
        ))}
    </dl>
  );
}
export async function CustomerQr({
  storeId,
  customerId,
  lang,
}: {
  storeId: string;
  customerId: string;
  lang: Language;
}) {
  const user = await requireUser();
  const token = await withIdentityTransaction(user.id, async client =>
    (await client.query("SELECT customer_qr($1,$2) AS data", [storeId,customerId])).rows[0].data.token as string);
  const url = readAuthEnvironment().origin + `/customer/${storeId}/scan?token=${token}`;
  const qr = await QRCode.toDataURL(url, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: "M",
  });
  return (
    <div className="rw-qr">
      <Image
        src={qr}
        width={200}
        height={200}
        alt={text(lang, "qr")}
        unoptimized
      />
      <small>
        {text(lang, "customerId")}: {customerId}
      </small>
    </div>
  );
}
export async function CustomerLoyalty({
  store,
  customer,
  rewards,
  lang,
  rewardPage = 1,
  rewardTotal = rewards.length,
}: {
  store: RestaurantRecord;
  customer: RestaurantRecord;
  rewards: RestaurantRecord[];
  lang: Language;
  rewardPage?: number;
  rewardTotal?: number;
}) {
  const storeId = String(store.id);
  const allowed = (p: string) =>
    store.role === "owner" || (store.permissions as string[]).includes(p);
  const balance = BigInt(String(customer.balance));
  const active = Boolean(store.subscription_active);
  const unit = text(
    lang,
    store.loyalty_kind === "points" ? "points" : "stamps",
  );
  return (
    <>
      <section
        className="rw-card rw-customer-card"
        style={{
          background: String(store.secondary_color),
          borderColor: String(store.primary_color),
        }}
      >
        <div>
          {store.logo_data ? (
            <Image
              src={String(store.logo_data)}
              alt={String(store.name)}
              width={54}
              height={54}
              unoptimized
            />
          ) : null}
          <h1>{String(customer.name)}</h1>
          <p dir="ltr">{String(customer.phone ?? "")}</p>
          <span>{text(lang, "balance")}</span>
          <strong
            className="rw-balance"
            style={{ color: String(store.primary_color) }}
          >
            {formatUnits(customer.balance, lang)} <small>{unit}</small>
          </strong>
        </div>
        <CustomerQr
          storeId={storeId}
          customerId={String(customer.id)}
          lang={lang}
        />
      </section>
      <div className="rw-two">
        {allowed("earn") && active && (
          <section className="rw-card">
            <h2>{text(lang, "earn")}</h2>
            <RestaurantForm
              action="earn"
              storeId={storeId}
              fixed={{ accountId: customer.account_id }}
              fields={[
                {
                  name: "amount",
                  label: "units",
                  type: "number",
                  min: 1,
                  max: 1000000,
                  value: Number(store.earn_units),
                },
              ]}
              label={store.earning_mode === "visit" ? "visit" : "earn"}
              lang={lang}
            />
            {store.earning_mode === "purchase" && (
              <>
                <p className="rw-muted">
                  {formatUnits(store.earn_units, lang)} {unit} /{" "}
                  {String(store.spend_amount)}
                </p>
                <RestaurantForm
                  action="earn"
                  storeId={storeId}
                  fixed={{ accountId: customer.account_id }}
                  fields={[
                    {
                      name: "spend",
                      label: "spend",
                      type: "number",
                      min: 0.01,
                      max: 100000000,
                      step: "0.01",
                    },
                  ]}
                  label="purchase"
                  lang={lang}
                />
              </>
            )}
          </section>
        )}
        {allowed("deduct") && active && balance > 0n && (
          <section className="rw-card">
            <h2>{text(lang, "deduct")}</h2>
            <RestaurantForm
              action="deduct"
              storeId={storeId}
              fixed={{ accountId: customer.account_id }}
              fields={[
                {
                  name: "amount",
                  label: "units",
                  type: "number",
                  min: 1,
                  max: Number(balance < 1000000n ? balance : 1000000n),
                },
                { name: "note", label: "reason" },
              ]}
              label="deduct"
              confirm="confirmDeduct"
              lang={lang}
            />
          </section>
        )}
      </div>
      <section className="rw-card">
        <h2>{text(lang, "available")}</h2>
        <div className="rw-rewards">
          {rewards
            .filter((r) => r.enabled && !r.archived_at)
            .map((r) => (
              <article key={String(r.id)}>
                {r.image_data ? (
                  <Image
                    src={String(r.image_data)}
                    alt={String(r.name)}
                    width={70}
                    height={70}
                    unoptimized
                  />
                ) : null}
                <div>
                  <strong>{String(r.name)}</strong>
                  <small>
                    {formatUnits(r.cost, lang)} {unit}
                  </small>
                </div>
                {allowed("redeem") &&
                active &&
                balance >= BigInt(String(r.cost)) ? (
                  <RestaurantForm
                    action="redeem"
                    storeId={storeId}
                    fixed={{ accountId: customer.account_id, rewardId: r.id }}
                    label="redeem"
                    confirm="confirmRedeem"
                    lang={lang}
                  />
                ) : (
                  <span className="rw-muted">
                    {balance < BigInt(String(r.cost))
                      ? text(lang, "notEnough")
                      : "—"}
                  </span>
                )}
              </article>
            ))}
        </div>
        {!rewards.some((r) => r.enabled && !r.archived_at) && (
          <Empty lang={lang} />
        )}
        <PageLinks
          page={rewardPage}
          total={rewardTotal}
          lang={lang}
          pageParameter="rewardPage"
        />
      </section>
    </>
  );
}
export async function SettingsView({
  store,
  lang,
}: {
  store: RestaurantRecord;
  lang: Language;
}) {
  const walletPreviewQr = await QRCode.toDataURL("LYORA-WALLET-PREVIEW", { width: 180, margin: 1, errorCorrectionLevel: "M" });
  return (
    <div className="rw-settings-layout">
      <RestaurantSettingsForm storeId={String(store.id)} fields={restaurantSettingsFields(lang, store)} lang={lang} initialWalletDesign={store.wallet_design} walletPreviewQr={walletPreviewQr} walletPreviewLogo={typeof store.logo_data === "string" ? store.logo_data : null} />
      <aside className="rw-settings-aside">
      <section className="rw-card">
        <h2>{text(lang, "customerLoginLink")}</h2>
        <p className="rw-muted">{text(lang, "customerLoginHelp")}</p>
        <RestaurantCustomerLink url={`${readAuthEnvironment().origin}${customerPath(String(store.slug))}?lang=${lang}`} lang={lang}/>
      </section>
      <section className="rw-card">
        <h2>{text(lang, "security")}</h2>
        <RestaurantPassword lang={lang} />
      </section>
      </aside>
    </div>
  );
}
