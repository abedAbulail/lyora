import { requireApiUser } from "@/server/auth/session";
import { accessError } from "@/server/auth/http";
import { withIdentityTransaction } from "@/server/db";
import { listAccessibleStores } from "@/modules/accounts/access";

export async function GET() {
  try {
    const user = await requireApiUser();
    const stores = await withIdentityTransaction(user.id, listAccessibleStores);
    return Response.json(
      {
        ...user,
        restaurantId:
          stores.find((s) => s.role === "owner" || s.role === "employee")?.id ??
          null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return accessError(error);
  }
}
