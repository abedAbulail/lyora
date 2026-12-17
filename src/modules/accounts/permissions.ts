export const storeActions = [
  "view_store", "manage_store", "manage_team", "view_customers",
  "award_loyalty", "redeem_rewards", "view_own_card",
] as const;

export type StoreAction = typeof storeActions[number];
export type StoreRole = "owner" | "employee" | "customer";

const permissions: Record<StoreRole, readonly StoreAction[]> = {
  owner: ["view_store", "manage_store", "manage_team", "view_customers", "award_loyalty", "redeem_rewards"],
  employee: ["view_store", "view_customers", "award_loyalty", "redeem_rewards"],
  customer: ["view_own_card"],
};

export function canPerform(role: StoreRole, action: StoreAction): boolean {
  return permissions[role].includes(action);
}
