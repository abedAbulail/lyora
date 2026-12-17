import { z } from "zod";
import { requireApiUser } from "@/server/auth/session";
import { readAuthEnvironment } from "@/server/auth/environment";
import { AccessDenied } from "@/modules/accounts/access";
import { restaurantMutation } from "@/modules/stores/restaurant";
import {
  restaurantContext,
  restaurantList,
  restaurantStats,
  restaurantMutate,
} from "@/server/restaurant-workspace";

function failure(error: unknown) {
  if (error instanceof AccessDenied)
    return Response.json({ message: error.message }, { status: error.status });
  if (error instanceof z.ZodError)
    return Response.json(
      { message: error.issues.map((i) => i.message).join(" ") },
      { status: 400 },
    );
  if (error && typeof error === "object" && "code" in error) {
    if (error.code === "42501")
      return Response.json(
        { message: "Access denied / غير مسموح." },
        { status: 403 },
      );
    if (
      ["22023", "23505", "23514", "23502", "23503"].includes(String(error.code))
    )
      return Response.json(
        {
          message: "message" in error ? String(error.message) : "Invalid data.",
        },
        { status: 400 },
      );
  }
  return Response.json(
    {
      message:
        "Service unavailable. Please try again. / الخدمة غير متاحة، حاول مجددًا.",
    },
    { status: 503 },
  );
}
type Context = { params: Promise<{ storeId: string; resource: string }> };
export async function GET(request: Request, { params }: Context) {
  try {
    const user = await requireApiUser();
    const { storeId, resource } = await params;
    let data;
    if (resource === "context")
      data = await restaurantContext(user.id, storeId);
    else if (resource === "stats")
      data = await restaurantStats(user.id, storeId);
    else
      data = await restaurantList(
        user.id,
        storeId,
        resource,
        Object.fromEntries(new URL(request.url).searchParams),
      );
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}
export async function POST(request: Request, { params }: Context) {
  try {
    if (request.headers.get("origin") !== readAuthEnvironment().origin)
      throw new AccessDenied();
    const user = await requireApiUser();
    const { storeId, resource } = await params;
    if (resource !== "manage")
      return Response.json({ message: "Not found." }, { status: 404 });
    if (!request.headers.get("content-type")?.startsWith("application/json"))
      return Response.json({ message: "JSON required." }, { status: 415 });
    const body = await request.text();
    if (body.length > 2000000)
      return Response.json(
        { message: "Images or request are too large." },
        { status: 413 },
      );
    let data: unknown;
    try {
      data = JSON.parse(body);
    } catch {
      return Response.json({ message: "Invalid JSON." }, { status: 400 });
    }
    return Response.json(
      await restaurantMutate(user.id, storeId, restaurantMutation.parse(data)),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return failure(error);
  }
}
