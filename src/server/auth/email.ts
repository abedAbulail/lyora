import { mkdir, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import nodemailer from "nodemailer";
import { readAuthEnvironment } from "./environment";

export interface AuthMessage { to: string; url: string; purpose: "verify" | "reset" }

export async function deliverAuthEmail(message: AuthMessage) {
  const config = readAuthEnvironment();
  if (config.AUTH_EMAIL_MODE === "disabled") return;
  const subject = message.purpose === "verify" ? "تأكيد بريدك في Lyora" : "إعادة تعيين كلمة مرور Lyora";
  if (config.AUTH_EMAIL_MODE === "preview") {
    const directory = resolve(".local/mail");
    await mkdir(directory, { recursive: true });
    await writeFile(resolve(directory, `${Date.now()}-${randomUUID()}.json`), JSON.stringify({ ...message, subject }, null, 2), { mode: 0o600 });
    return;
  }
  const transport = nodemailer.createTransport(process.env.SMTP_URL!);
  await transport.sendMail({ from: process.env.AUTH_EMAIL_FROM!, to: message.to, subject, text: `${subject}\n\n${message.url}\n\nإذا لم تطلب هذه العملية تجاهل الرسالة.` });
}
