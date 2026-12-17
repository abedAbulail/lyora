import { businessRequest } from "@/modules/stores/schemas";
import { requireApiUser } from "@/server/auth/session";
import { readAuthEnvironment } from "@/server/auth/environment";
import { accessError } from "@/server/auth/http";
import { executeBusiness } from "@/server/business";
import { AccessDenied } from "@/modules/accounts/access";

const messages: Record<string, string> = {
  "insufficient balance": "الرصيد غير كافٍ لاستبدال هذه المكافأة.",
  "subscription inactive": "فعّل اشتراك المطعم أولًا.",
  "program type cannot change after rewards or transactions exist": "لا يمكن تغيير نوع الولاء بعد إضافة مكافآت أو تسجيل عمليات.",
  "existing account must verify email first": "الحساب الموجود بهذا البريد يحتاج تأكيد بريده أولًا.",
};

export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== readAuthEnvironment().origin) throw new AccessDenied();
    const user = await requireApiUser();
    if (!request.headers.get("content-type")?.startsWith("application/json")) return Response.json({ message: "يلزم طلب JSON." }, { status: 415 });
    const text = await request.text();
    if (text.length > 16000) return Response.json({ message: "الطلب كبير جدًا." }, { status: 413 });
    let body: unknown;
    try { body = JSON.parse(text); } catch { return Response.json({ message: "بيانات الطلب غير صالحة." }, { status: 400 }); }
    const input = businessRequest.safeParse(body);
    if (!input.success) return Response.json({ message: "تحقق من الحقول المطلوبة والقيم المدخلة." }, { status: 400 });
    const result = await executeBusiness(user.id, input.data);
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error) {
      if (error.code === "42501") return accessError(new AccessDenied());
      if (error.code === "22023" || error.code === "23505" || error.code === "23514" || error.code === "23502" || error.code === "23503") {
        const message = "message" in error && typeof error.message === "string" ? messages[error.message] : undefined;
        return Response.json({ message: message ?? "تعذرت العملية. تحقق من البيانات وحالة المطعم وحاول مجددًا." }, { status: error.code === "23505" ? 409 : 400 });
      }
    }
    return accessError(error);
  }
}
