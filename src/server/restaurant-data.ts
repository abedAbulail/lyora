import "server-only";
import { AccessDenied } from "@/modules/accounts/access";
import { withIdentityTransaction, withStoreTransaction } from "./db";

export interface RestaurantRow {
  id: string; name: string; slug: string; status: "active" | "suspended" | "archived";
  loyalty_kind: "points" | "stamps"; phone: string; address: string; owner_email?: string;
  subscription_active: boolean; expires_at: Date | null; customer_count: number;
}
export interface CustomerRow { id: string; display_name: string; phone: string | null; account_id: string; balance: string }
export interface RewardRow { id: string; name: string; cost: string }
export interface EntryRow { id: string; display_name: string; kind: string; amount: string; created_at: Date }

export async function getPlatformData(userId: string) {
  return withIdentityTransaction(userId, async (client, identity) => {
    if (identity.platformRole !== "platform_admin") throw new AccessDenied();
    const restaurants = await client.query<RestaurantRow>(`SELECT s.*,
      coalesce((SELECT a.email FROM store_memberships m JOIN auth_users a ON a.id=m.user_id WHERE m.store_id=s.id AND m.role='owner' AND m.disabled_at IS NULL ORDER BY m.created_at LIMIT 1),'') AS owner_email,
      coalesce(sub.status='active' AND sub.expires_at>now(),false) AS subscription_active,sub.expires_at,
      (SELECT count(*)::int FROM customers c WHERE c.store_id=s.id AND c.archived_at IS NULL) AS customer_count
      FROM stores s LEFT JOIN store_subscriptions sub ON sub.store_id=s.id ORDER BY s.created_at DESC LIMIT 200`);
    const users = await client.query<{ id: string; name: string; email: string; role: string; disabled: boolean; created_at: Date }>("SELECT * FROM platform_user_directory()");
    const counts = await client.query<{ users: number; stores: number; customers: number; entries: number; active: number }>(`SELECT
      (SELECT count(id)::int FROM app_users) AS users,(SELECT count(*)::int FROM stores) AS stores,
      (SELECT count(*)::int FROM customers WHERE archived_at IS NULL) AS customers,(SELECT count(*)::int FROM loyalty_entries) AS entries,
      (SELECT count(*)::int FROM store_subscriptions sub JOIN stores s ON s.id=sub.store_id WHERE s.status='active' AND sub.status='active' AND sub.expires_at>now()) AS active`);
    return { restaurants: restaurants.rows, users: users.rows, counts: counts.rows[0] };
  });
}

export async function getRestaurantData(userId: string, storeId: string) {
  return withStoreTransaction(userId, storeId, "view_store", async (client, _identity, role) => {
    const store = await client.query<RestaurantRow>(`SELECT s.*,coalesce(sub.status='active' AND sub.expires_at>now(),false) AS subscription_active,sub.expires_at,
      (SELECT count(*)::int FROM customers WHERE store_id=s.id AND archived_at IS NULL) AS customer_count
      FROM stores s LEFT JOIN store_subscriptions sub ON sub.store_id=s.id WHERE s.id=$1`, [storeId]);
    const customers = await client.query<CustomerRow>(`SELECT c.id,c.display_name,c.phone,a.id AS account_id,coalesce(sum(e.amount),0)::text AS balance
      FROM customers c JOIN loyalty_accounts a ON a.customer_id=c.id AND a.store_id=c.store_id
      JOIN loyalty_programs p ON p.id=a.program_id AND p.store_id=a.store_id AND p.status='active'
      LEFT JOIN loyalty_entries e ON e.account_id=a.id AND e.store_id=a.store_id
      WHERE c.store_id=$1 AND c.archived_at IS NULL GROUP BY c.id,a.id ORDER BY c.created_at DESC LIMIT 100`, [storeId]);
    const rewards = await client.query<RewardRow>("SELECT id,name,cost::text FROM rewards WHERE store_id=$1 AND archived_at IS NULL ORDER BY cost,id", [storeId]);
    const entries = await client.query<EntryRow>(`SELECT e.id,c.display_name,e.kind,e.amount::text,e.created_at FROM loyalty_entries e
      JOIN loyalty_accounts a ON a.id=e.account_id AND a.store_id=e.store_id JOIN customers c ON c.id=a.customer_id AND c.store_id=a.store_id
      WHERE e.store_id=$1 ORDER BY e.created_at DESC,e.id DESC LIMIT 30`, [storeId]);
    return { store: store.rows[0], role, customers: customers.rows, rewards: rewards.rows, entries: entries.rows };
  });
}

export async function getCustomerCard(userId: string, storeId: string) {
  return withStoreTransaction(userId, storeId, "view_own_card", async (client, identity) => {
    const card = await client.query<{ name: string; loyalty_kind: "points" | "stamps"; display_name: string; balance: string;customer_id:string;logo_data:string;primary_color:string;secondary_color:string }>(`SELECT s.name,s.loyalty_kind,s.logo_data,s.primary_color,s.secondary_color,c.id AS customer_id,c.display_name,coalesce(sum(e.amount),0)::text AS balance
      FROM customers c JOIN stores s ON s.id=c.store_id JOIN loyalty_accounts a ON a.customer_id=c.id AND a.store_id=c.store_id
      LEFT JOIN loyalty_entries e ON e.account_id=a.id AND e.store_id=a.store_id
      WHERE c.store_id=$1 AND c.user_id=$2 AND c.archived_at IS NULL GROUP BY s.id,c.id`, [storeId, identity.id]);
    const rewards = await client.query<RewardRow>("SELECT id,name,cost::text FROM rewards WHERE store_id=$1 AND archived_at IS NULL ORDER BY cost", [storeId]);
    const entries = await client.query<EntryRow>(`SELECT e.id,c.display_name,e.kind,e.amount::text,e.created_at FROM loyalty_entries e
      JOIN loyalty_accounts a ON a.id=e.account_id AND a.store_id=e.store_id JOIN customers c ON c.id=a.customer_id AND c.store_id=a.store_id
      WHERE c.store_id=$1 AND c.user_id=$2 ORDER BY e.created_at DESC LIMIT 30`, [storeId, identity.id]);
    return { card: card.rows[0], rewards: rewards.rows, entries: entries.rows };
  });
}

export async function getRestaurantDirectory(userId: string) {
  return withIdentityTransaction(userId, async (client) => {
    const result = await client.query<RestaurantRow>(`SELECT s.*,coalesce(sub.status='active' AND sub.expires_at>now(),false) AS subscription_active,sub.expires_at,0 AS customer_count
      FROM stores s LEFT JOIN store_subscriptions sub ON sub.store_id=s.id WHERE s.status='active' ORDER BY s.created_at DESC LIMIT 100`);
    return result.rows;
  });
}
