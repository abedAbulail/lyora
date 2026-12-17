import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { AccessDenied } from "@/modules/accounts/access";
import { restaurantFilters } from "@/modules/stores/restaurant";
import {
  restaurantContext as loadContext,
  restaurantList as loadList,
  restaurantStats as loadStats,
} from "@/server/restaurant-workspace";
import { text } from "@/lib/restaurant-i18n";
import {
  RestaurantShell,
  RestaurantHeading,
  RestaurantStats,
  CustomerSearch,
  CustomerTable,
  EmployeeManager,
  RewardManager,
  TransactionTable,
  ActivityList,
  CustomerLoyalty,
  SettingsView,
  PageLinks,
} from "@/components/restaurant-view";
import { RestaurantForm } from "@/components/restaurant-controls";
async function authorized<T>(operation: Promise<T>) {
  try {
    return await operation;
  } catch (error) {
    if (
      error instanceof AccessDenied ||
      (error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "42501")
    )
      notFound();
    throw error;
  }
}
const restaurantContext = (...args: Parameters<typeof loadContext>) =>
  authorized(loadContext(...args));
const restaurantList = (...args: Parameters<typeof loadList>) =>
  authorized(loadList(...args));
const restaurantStats = (...args: Parameters<typeof loadStats>) =>
  authorized(loadStats(...args));

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ storeId: string; section?: string[] }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const { storeId, section: parts = [] } = await params;
  const raw = await searchParams;
  const lang = raw.lang === "en" ? "en" : "ar";
  const section = parts[0] ?? "";
  if (!z.uuid().safeParse(storeId).success || parts.length > 2) notFound();
  if (parts.length > 1 && section !== "customers") notFound();
  const store = await restaurantContext(user.id, storeId);
  const owner = store.role === "owner";
  const permissions = store.permissions as string[];
  const can = (p: string) => owner || permissions.includes(p);
  const zone = String(store.timezone);
  const f = restaurantFilters.safeParse(raw);
  if (!f.success)
    return (
      <RestaurantShell store={store} lang={lang} section={section}>
        <p role="alert">
          {lang === "ar" ? "تحقق من معايير البحث." : "Invalid search filters."}
        </p>
      </RestaurantShell>
    );
  if (["employees", "rewards", "settings"].includes(section) && !owner)
    notFound();
  let content: React.ReactNode;
  if (!section) {
    const stats = can("history")
      ? await restaurantStats(user.id, storeId)
      : null;
    const activity = can("history")
      ? await restaurantList(user.id, storeId, "activity")
      : null;
    content = (
      <>
        <RestaurantHeading
          lang={lang}
          title="dashboard"
          description={text(lang, "overviewDescription")}
        />
        {stats && (
          <RestaurantStats counts={stats.counts} top={stats.top} lang={lang} />
        )}
        {activity && (
          <section className="rw-card">
            <h2>{text(lang, "activity")}</h2>
            <ActivityList
              rows={activity.rows.slice(0, 8)}
              lang={lang}
              zone={zone}
            />
          </section>
        )}
      </>
    );
  } else if (section === "customers") {
    if (!can("customers")) notFound();
    if (parts[1]) {
      if (!z.uuid().safeParse(parts[1]).success) notFound();
      const customer = (
        await restaurantList(user.id, storeId, "customers", {
          customerId: parts[1],
        })
      ).rows[0];
      if (!customer) notFound();
      const rewards = await restaurantList(user.id, storeId, "rewards", {
        status: "active",
        page: f.data.rewardPage,
      });
      const transactions = can("history")
        ? await restaurantList(user.id, storeId, "transactions", {
            ...f.data,
            customerId: parts[1],
          })
        : null;
      content = (
        <>
          <RestaurantHeading lang={lang} title="customers" />
          <CustomerLoyalty
            store={store}
            customer={customer}
            rewards={rewards.rows}
            rewardPage={f.data.rewardPage}
            rewardTotal={rewards.total}
            lang={lang}
          />
          {transactions && (
            <section className="rw-card">
              <h2>{text(lang, "history")}</h2>
              <TransactionTable
                rows={transactions.rows}
                lang={lang}
                zone={zone}
              />
              <PageLinks
                total={transactions.total}
                page={f.data.page}
                lang={lang}
              />
            </section>
          )}
        </>
      );
    } else {
      const customers = await restaurantList(
        user.id,
        storeId,
        "customers",
        f.data,
      );
      content = (
        <>
          <RestaurantHeading lang={lang} title="customers" description={lang === "ar" ? "تعرف على عملائك وتابع أرصدة الولاء من مكان واحد." : "Get to know your customers and manage their loyalty balances."} />
          <div className="rw-customers-layout">
          <section className="rw-card rw-customer-directory">
            <header className="rw-directory-heading"><div><h2>{lang === "ar" ? "دليل العملاء" : "Customer directory"}</h2><p>{lang === "ar" ? "ابحث عن عميل لعرض بطاقة الولاء وتفاصيل الرصيد." : "Find a customer to view their loyalty card and balance."}</p></div><span className="rw-badge">{customers.total.toLocaleString(lang)} {lang === "ar" ? "عميل" : "customers"}</span></header>
            <CustomerSearch storeId={storeId} lang={lang} q={f.data.q} />
            <CustomerTable
              storeId={storeId}
              rows={customers.rows}
              lang={lang}
            />
            <PageLinks
              total={customers.total}
              page={f.data.page}
              lang={lang}
              q={f.data.q}
            />
          </section>
          <section className="rw-card rw-customer-register">
            <span className="rw-team-icon" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M19 8v6m-3-3h6"/></svg></span>
            <h2>{text(lang, "newCustomer")}</h2>
            <p>{lang === "ar" ? "ابدأ علاقة جديدة. أضف بيانات العميل لإنشاء حساب الولاء." : "Start a new connection. Add a customer to create their loyalty account."}</p>
            <RestaurantForm
              action="customer"
              storeId={storeId}
              fields={[
                { name: "name", label: "name" },
                { name: "phone", label: "phone", type: "tel" },
              ]}
              label="newCustomer"
              lang={lang}
            />
          </section>
          </div>
        </>
      );
    }
  } else if (section === "employees") {
    const result = await restaurantList(user.id, storeId, "employees", f.data);
    content = (
      <>
        <RestaurantHeading lang={lang} title="employees" />
        <EmployeeManager storeId={storeId} rows={result.rows} lang={lang} />
        <PageLinks total={result.total} page={f.data.page} lang={lang} />
      </>
    );
  } else if (section === "rewards") {
    const result = await restaurantList(user.id, storeId, "rewards", f.data);
    content = (
      <>
        <RestaurantHeading lang={lang} title="rewards" />
        <RewardManager storeId={storeId} rows={result.rows} lang={lang} />
        <PageLinks total={result.total} page={f.data.page} lang={lang} />
      </>
    );
  } else if (section === "activity") {
    const result = await restaurantList(user.id, storeId, "activity", f.data);
    content = (
      <>
        <RestaurantHeading lang={lang} title="activity" />
        <section className="rw-card">
          <form className="rw-search-form">
            <input type="hidden" name="lang" value={lang} />
            <label>
              {text(lang, "type")}
              <input name="q" defaultValue={f.data.q} />
            </label>
            <button>{text(lang, "searchButton")}</button>
          </form>
          <ActivityList rows={result.rows} lang={lang} zone={zone} />
          <PageLinks
            total={result.total}
            page={f.data.page}
            lang={lang}
            q={f.data.q}
          />
        </section>
      </>
    );
  } else if (section === "settings")
    content = (
      <>
        <RestaurantHeading lang={lang} title="settings" />
        <SettingsView store={store} lang={lang} />
      </>
    );
  else notFound();
  return (
    <RestaurantShell store={store} lang={lang} section={section}>
      {content}
    </RestaurantShell>
  );
}
