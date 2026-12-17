import "server-only";
import { hashPassword } from "better-auth/crypto";
import { withIdentityTransaction } from "./db";
import { AccessDenied } from "@/modules/accounts/access";
import type {
  AdminFilters,
  AdminMutation,
  Dataset,
} from "@/modules/accounts/admin";
import { getCurrentUser, requireApiUser } from "./auth/session";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";

export async function requireAdmin(api = false) {
  const user = api ? await requireApiUser() : await getCurrentUser();
  if (!user) {
    if (api) throw new AccessDenied(401);
    redirect("/admin/login");
  }
  if (user.platformRole !== "platform_admin") {
    if (api) throw new AccessDenied();
    redirect("/admin/login?denied=1");
  }
  return user;
}
export async function adminTransaction<T>(
  userId: string,
  operation: (client: PoolClient) => Promise<T>,
) {
  return withIdentityTransaction(userId, async (client, identity) => {
    if (identity.platformRole !== "platform_admin") throw new AccessDenied();
    return operation(client);
  });
}
export type AdminRow = Record<string, unknown>;
export function selection(f: AdminFilters, kind: Dataset) {
  const params: unknown[] = [];
  const clauses: string[] = [];
  const bind = (value: unknown) => {
    params.push(value);
    return `$${params.length + 1}`;
  };
  if (f.q)
    clauses.push(
      `r::text ILIKE ${bind("%" + f.q.replace(/[\\%_]/g, "\\$&") + "%")}`,
    );
  if (f.status)
    clauses.push(
      `r->>'${kind === "subscriptions" ? "subscription_status" : kind === "activity" ? "action" : "status"}'=${bind(f.status)}`,
    );
  if (f.payment === "overdue") clauses.push(`r->>'overdue'='true'`);
  else if (f.payment) clauses.push(`r->>'payment_status'=${bind(f.payment)}`);
  if (f.type) clauses.push(`r->>'business_type'=${bind(f.type)}`);
  if (f.storeId)
    clauses.push(`coalesce(r->>'store_id',r->>'id')=${bind(f.storeId)}`);
  if (f.from)
    clauses.push(
      `coalesce(r->>'report_date',r->>'created_at')::timestamptz>=${bind(f.from)}::date`,
    );
  if (f.to)
    clauses.push(
      `coalesce(r->>'report_date',r->>'created_at')::timestamptz<${bind(f.to)}::date+interval '1 day'`,
    );
  return {
    params,
    where: clauses.length ? "WHERE " + clauses.join(" AND ") : "",
  };
}
export async function records(
  userId: string,
  kind: Dataset,
  f: AdminFilters,
  all = false,
) {
  return adminTransaction(userId, async (client) => {
    const { params, where } = selection(f, kind);
    const sort =
      f.sort === "amount" ? `(r->>'amount')::numeric` : `r->>'${f.sort}'`;
    const order = `${sort} ${f.direction} NULLS LAST,r->>'id',r->>'store_id'`;
    const result = await client.query<{ total: string; rows: AdminRow[] }>(
      `WITH filtered AS MATERIALIZED (SELECT r FROM admin_records($1) r ${where}),
       page AS (SELECT r FROM filtered ORDER BY ${order} LIMIT ${all ? 50001 : f.pageSize} OFFSET ${all ? 0 : (f.page - 1) * f.pageSize})
       SELECT (SELECT count(*) FROM filtered) AS total,
       coalesce((SELECT jsonb_agg(r ORDER BY ${order}) FROM page),'[]'::jsonb) AS rows`,
      [kind, ...params],
    );
    const total = Number(result.rows[0].total);
    if (all && total > 50000)
      throw new Error("Export exceeds 50,000 records. Narrow the date range.");
    return { rows: result.rows[0].rows, total };
  });
}
export async function mutateAdmin(userId: string, input: AdminMutation) {
  const hash =
    input.action === "create" ? await hashPassword(input.password) : null;
  return adminTransaction(userId, async (client) => {
    if (input.action === "create") {
      const owner = await client.query<{ id: string }>(
        "SELECT admin_create_owner($1,$2,$3) AS id",
        [input.ownerName, input.email, hash],
      );
      const created = await client.query<{ id: string }>(
        "SELECT create_restaurant($1,$2,$3,$4,$5) AS id",
        [input.name, input.kind, input.phone, input.address, owner.rows[0].id],
      );
      await client.query("SELECT admin_manage('edit',$1,$2)", [
        created.rows[0].id,
        JSON.stringify(inputWithoutSecrets(input)),
      ]);
      return { id: created.rows[0].id };
    }
    if (input.action === "status")
      await client.query("SELECT admin_set_restaurant_status($1,$2)", [
        input.storeId,
        input.status,
      ]);
    else if (input.action === "account")
      await client.query("SELECT admin_set_user_state($1,$2)", [
        input.userId,
        input.disabled,
      ]);
    else
      await client.query("SELECT admin_manage($1,$2,$3)", [
        input.action,
        input.storeId,
        JSON.stringify(input),
      ]);
    return { updated: true };
  });
}
function inputWithoutSecrets(
  input: Extract<AdminMutation, { action: "create" }>,
) {
  return {
    name: input.name,
    phone: input.phone,
    address: input.address,
    businessType: input.businessType,
  };
}
export async function dashboard(userId: string, from: string, to: string) {
  return adminTransaction(userId, async (client) => {
    // One consistent database snapshot; all charts use this same date range.
    const result = await client.query<{
      data: {
        counts: Record<string, number>;
        currencies: AdminRow[];
        daily: AdminRow[];
        revenue: AdminRow[];
        distribution: AdminRow[];
        payments: AdminRow[];
      };
    }>(
      `
 WITH b AS MATERIALIZED (SELECT r FROM admin_records('businesses') r),
 s AS MATERIALIZED (SELECT r FROM admin_records('subscriptions') r),
 p AS MATERIALIZED (SELECT r FROM admin_records('payments') r),
 days AS (SELECT generate_series($1::date,$2::date,'1 day') AS day)
 SELECT jsonb_build_object(
 'counts',jsonb_build_object(
 'Businesses',(SELECT count(*) FROM b WHERE r->>'deleted_at' IS NULL),
 'Active businesses',(SELECT count(*) FROM b WHERE r->>'status'='active'),
 'Suspended businesses',(SELECT count(*) FROM b WHERE r->>'status'='suspended'),
 'Employees',(SELECT count(*) FROM admin_records('employees')),
 'Active subscriptions',(SELECT count(*) FROM s WHERE r->>'subscription_status'='active' AND r->>'deleted_at' IS NULL),
 'Expired subscriptions',(SELECT count(*) FROM s WHERE r->>'subscription_status'='expired'),
 'Pending subscriptions',(SELECT count(*) FROM s WHERE r->>'subscription_status'='pending'),
 'Unpaid subscriptions',(SELECT count(*) FROM s WHERE r->>'payment_status' IN ('unpaid','partial')),
 'Overdue subscriptions',(SELECT count(*) FROM s WHERE r->>'overdue'='true'),
 'Total subscriptions',(SELECT count(*) FROM s)),
 'currencies',coalesce((SELECT jsonb_agg(x) FROM (SELECT currency,
 coalesce((SELECT sum((r->>'amount')::numeric) FROM p WHERE r->>'currency'=c.currency),0) AS collected,
 coalesce((SELECT sum((r->>'price')::numeric/(r->>'interval_months')::numeric) FROM s WHERE r->>'currency'=c.currency AND r->>'subscription_status'='active' AND r->>'deleted_at' IS NULL),0) AS mrr
 FROM (SELECT r->>'currency' AS currency FROM s UNION SELECT r->>'currency' FROM p) c) x),'[]'),
 'daily',(SELECT jsonb_agg(x ORDER BY x.day) FROM (SELECT to_char(day,'YYYY-MM-DD') AS day,
 (SELECT count(*) FROM b WHERE (r->>'created_at')::date=day::date) AS registrations,
 (SELECT count(*) FROM b WHERE (r->>'created_at')::date<=day::date) AS growth FROM days) x),
 'revenue',coalesce((SELECT jsonb_agg(x) FROM (SELECT to_char((r->>'paid_at')::timestamptz,'YYYY-MM') AS month,r->>'currency' AS currency,sum((r->>'amount')::numeric) AS revenue FROM p WHERE (r->>'paid_at')::timestamptz>=$1::date AND (r->>'paid_at')::timestamptz<$2::date+interval '1 day' GROUP BY 1,2 ORDER BY 1,2) x),'[]'),
 'distribution',coalesce((SELECT jsonb_agg(x) FROM (SELECT r->>'subscription_status' AS label,count(*) AS value FROM s GROUP BY 1) x),'[]'),
 'payments',coalesce((SELECT jsonb_agg(x) FROM (SELECT r->>'payment_status' AS label,count(*) AS value FROM s GROUP BY 1) x),'[]')
 ) AS data`,
      [from, to],
    );
    return result.rows[0].data;
  });
}
