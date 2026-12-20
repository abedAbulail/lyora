import QRCode from "qrcode";
import { getCustomerPortal, phoneLoginEnabled, type CustomerStore } from "@/server/customer-portal";
import { readAuthEnvironment } from "@/server/auth/environment";
import { AccessDenied } from "@/modules/accounts/access";
import { customerPath } from "@/modules/customers/portal";
import { CustomerFrame, CustomerLogin, CustomerPortal } from "./customer-portal";

export async function CustomerStorePage({ store, lang }: { store: CustomerStore; lang: "ar" | "en" }) {
  const path = customerPath(store.slug);
  let data;
  try { data = await getCustomerPortal(store.id); }
  catch (e) { if (!(e instanceof AccessDenied)) throw e; }
  if (!data) return <CustomerFrame lang={lang} storePath={path} branding={store}><CustomerLogin key={store.id} storeId={store.id} name={store.name} lang={lang} returnPath={path} phoneOnly={phoneLoginEnabled()} /></CustomerFrame>;
  data.card.wallet_design = store.wallet_design;
  const qr = await QRCode.toDataURL(`${readAuthEnvironment().origin}/customer/${store.id}/scan?token=${data.card.qr_token}`, { width: 300, margin: 3, errorCorrectionLevel: "M" });
  return <CustomerFrame lang={lang} storePath={path} branding={data?.card ?? store}><CustomerPortal key={store.id} initial={data} storeId={store.id} qr={qr} lang={lang} returnPath={path} /></CustomerFrame>;
}
