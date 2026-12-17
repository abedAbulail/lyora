import { AccessDenied } from "@/modules/accounts/access";

export function accessError(error: unknown) {
  const status = error instanceof AccessDenied ? error.status : 503;
  return Response.json({ message: status === 401 ? "يلزم تسجيل الدخول." : status === 403 ? "لا تملك صلاحية الوصول." : "الخدمة غير متاحة حاليًا." }, { status, headers: { "Cache-Control": "no-store" } });
}
