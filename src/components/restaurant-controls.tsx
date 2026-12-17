"use client";
import Image from "next/image";
import { useState, useRef, useEffect, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { text, type Language, type TextKey } from "@/lib/restaurant-i18n";
import { staffPermissions } from "@/modules/stores/restaurant";

export type RestaurantField = {
  name: string;
  label: TextKey;
  type?: string;
  value?: string | number;
  required?: boolean;
  options?: { value: string; label: string }[];
  min?: number;
  max?: number;
  step?: string;
  disabled?: boolean;
};
export function ImageInput({
  name,
  label,
  value = "",
  lang,
}: {
  name: string;
  label: string;
  value?: string;
  lang: Language;
}) {
  const [data, setData] = useState(value);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function read(file: File | undefined) {
    if (!file) return;
    setError("");
    setBusy(true);
    try {
      if (
        !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
        file.size > 10 * 1024 * 1024
      )
        throw Error(text(lang, "imageHelp"));
      const bitmap = await createImageBitmap(file);
      const ratio = Math.min(1, 480 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bitmap.width * ratio);
      canvas.height = Math.round(bitmap.height * ratio);
      canvas
        .getContext("2d")!
        .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      let encoded = canvas.toDataURL("image/webp", 0.8);
      if (encoded.length > 200000)
        encoded = canvas.toDataURL("image/webp", 0.5);
      if (encoded.length > 200000) throw Error(text(lang, "imageHelp"));
      setData(encoded);
    } catch (e) {
      setError(e instanceof Error ? e.message : text(lang, "retry"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rw-image-input" data-image-pending={busy}>
      <label>
        {label}
        <input
          aria-label={label}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => void read(e.target.files?.[0])}
        />
      </label>
      <input type="hidden" name={name} value={data} />
      {busy && <p role="status">{text(lang, "saving")}</p>}
      {data && (
        <div className="rw-image-preview">
          <Image src={data} width={64} height={64} alt={label} unoptimized />
          <button type="button" onClick={() => setData("")}>
            {text(lang, "remove")}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rw-error">
          {error}
        </p>
      )}
    </div>
  );
}
export function RestaurantFields({
  fields,
  lang,
}: {
  fields: RestaurantField[];
  lang: Language;
}) {
  return (
    <>
      {fields.map((f) =>
        f.type === "image" ? (
          <ImageInput
            key={f.name}
            name={f.name}
            label={text(lang, f.label)}
            value={String(f.value ?? "")}
            lang={lang}
          />
        ) : (
          <label key={f.name}>
            {text(lang, f.label)}
            {f.options ? (
              <select
                aria-label={text(lang, f.label)}
                name={f.name}
                defaultValue={f.value}
                disabled={f.disabled}
              >
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name={f.name}
                type={f.type ?? "text"}
                defaultValue={f.value}
                required={f.required ?? true}
                aria-label={text(lang, f.label)}
                min={f.min}
                max={f.max}
                step={f.step}
                readOnly={f.disabled}
                minLength={f.type === "password" ? 12 : undefined}
                maxLength={
                  f.type === "password"
                    ? 128
                    : f.type === "email"
                      ? 254
                      : f.name === "address"
                        ? 240
                        : 80
                }
                autoComplete={
                  f.type === "password" ? "new-password" : undefined
                }
              />
            )}
          </label>
        ),
      )}
    </>
  );
}
export function PermissionFields({
  permissions,
  lang,
}: {
  permissions: string[];
  lang: Language;
}) {
  return (
    <fieldset className="rw-permissions">
      <legend>{text(lang, "permissions")}</legend>
      {staffPermissions.map((p) => (
        <label key={p}>
          <input
            type="checkbox"
            name="permissions"
            value={p}
            defaultChecked={permissions.includes(p)}
            disabled={p === "customers"}
          />
          <span className="rw-permission-copy">
            <strong>{text(lang, ("permission_" + p) as TextKey)}</strong>
            <small>{p === "customers"
              ? lang === "ar" ? "صلاحية أساسية لكل موظف" : "Included for every employee"
              : p === "earn" ? lang === "ar" ? "منح الرصيد عند زيارة العميل" : "Award loyalty credit to customers"
              : p === "deduct" ? lang === "ar" ? "تعديل رصيد العميل بالخصم" : "Make deductions from customer balances"
              : p === "redeem" ? lang === "ar" ? "استبدال الرصيد بمكافآت" : "Exchange loyalty credit for rewards"
              : lang === "ar" ? "متابعة الإحصاءات وسجل العمليات" : "View statistics and transaction history"}</small>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
function readValues(form: HTMLFormElement) {
  const f = new FormData(form);
  return Object.fromEntries(f);
}
export function RestaurantForm({
  storeId,
  action,
  fixed = {},
  fields = [],
  label,
  lang,
  permissions,
  confirm,
  children,
}: {
  storeId: string;
  action: string;
  fixed?: Record<string, unknown>;
  fields?: RestaurantField[];
  label: TextKey;
  lang: Language;
  permissions?: string[];
  confirm?: TextKey;
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const [candidate, setCandidate] = useState<Record<string, unknown> | null>(
    null,
  );
  const lock = useRef(false);
  const key = useRef<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  async function send(body: Record<string, unknown>) {
    if (lock.current) return;
    lock.current = true;
    setCandidate(null);
    setPending(true);
    setMessage("");
    setError(false);
    try {
      const res = await fetch(`/api/restaurants/${storeId}/manage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.message ?? text(lang, "retry"));
      setMessage(text(lang, "saved"));
      key.current = null;
      if (data.customerId)
        router.push(
          `/restaurant/${storeId}/customers/${data.customerId}?lang=${lang}`,
        );
      else if (data.storeId)
        router.push(`/restaurant/${data.storeId}?lang=${lang}`);
      if (["earn", "deduct", "redeem", "customer", "purchase"].includes(action))
        form.current?.reset();
      router.refresh();
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : text(lang, "retry"));
    } finally {
      setPending(false);
      lock.current = false;
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (event.currentTarget.querySelector('[data-image-pending="true"]')) {
      setMessage(text(lang, "saving"));
      return;
    }
    const values = readValues(event.currentTarget);
    let body: Record<string, unknown> = { ...fixed, ...values, action };
    if (action === "settings") body = { action, settings: values };
    if (action === "employee")
      body = {
        ...body,
        active: values.active === "true",
        permissions: [
          "customers",
          ...new Set(
            new FormData(event.currentTarget).getAll("permissions").map(String),
          ),
        ],
      };
    if (action === "reward") body.active = values.active === "true";
    if (action === "purchase" && !values.name) delete body.name;
    if (["earn", "deduct", "redeem", "purchase"].includes(action)) {
      key.current ??= crypto.randomUUID();
      body.requestKey = key.current;
    }
    if (confirm) setCandidate(body);
    else void send(body);
  }
  return (
    <form
      ref={form}
      className={fields.length ? "rw-form" : "rw-inline"}
      onSubmit={submit}
    >
      {action === "employee" ? <div className="rw-employee-details">
        <h3>{lang === "ar" ? "بيانات الحساب" : "Account details"}</h3>
        <div className="rw-employee-inputs"><RestaurantFields fields={fields} lang={lang} /></div>
      </div> : <RestaurantFields fields={fields} lang={lang} />}
      {permissions && (
        <PermissionFields permissions={permissions} lang={lang} />
      )}
      {children}
      <button
        disabled={pending}
        className={
          action === "deduct" || action === "delete_reward" ? "rw-danger" : ""
        }
      >
        {pending ? text(lang, "saving") : text(lang, label)}
      </button>
      {message && (
        <p
          className={error ? "rw-error" : "rw-success"}
          role={error ? "alert" : "status"}
        >
          {message}
        </p>
      )}
      {candidate && (
        <dialog
          className="rw-dialog"
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={(e) => {
            e.preventDefault();
            setCandidate(null);
          }}
          aria-label={text(lang, "confirm")}
        >
          <h2>{text(lang, "confirm")}</h2>
          <p>{text(lang, confirm!)}</p>
          <div className="rw-actions">
            <button type="button" autoFocus onClick={() => setCandidate(null)}>
              {text(lang, "cancel")}
            </button>
            <button type="button" onClick={() => void send(candidate)}>
              {text(lang, "confirm")}
            </button>
          </div>
        </dialog>
      )}
    </form>
  );
}
export function RestaurantLogout({ lang }: { lang: Language }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  return (
    <div>
      <button
        disabled={pending}
        onClick={async () => {
          setPending(true);
          try {
            const r = await fetch("/api/auth/sign-out", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: "{}",
            });
            if (!r.ok) throw Error();
            window.location.replace("/restaurant/login?lang=" + lang);
          } catch {
            setError(true);
            setPending(false);
          }
        }}
      >
        {text(lang, "logout")}
      </button>
      {error && <p role="alert">{text(lang, "retry")}</p>}
    </div>
  );
}
export function RestaurantPassword({ lang }: { lang: Language }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <form
      className="rw-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setPending(true);
        setMessage("");
        try {
          const r = await fetch("/api/auth/change-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...readValues(form),
              revokeOtherSessions: true,
            }),
          });
          if (!r.ok) throw Error();
          form.reset();
          setMessage(text(lang, "saved"));
        } catch {
          setMessage(text(lang, "retry"));
        } finally {
          setPending(false);
        }
      }}
    >
      <label>
        {text(lang, "currentPassword")}
        <input
          type="password"
          name="currentPassword"
          autoComplete="current-password"
          required
        />
      </label>
      <label>
        {text(lang, "newPassword")}
        <input
          type="password"
          name="newPassword"
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          required
        />
      </label>
      <button disabled={pending}>{text(lang, "updatePassword")}</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
export function QrScanner({
  storeId,
  lang,
}: {
  storeId: string;
  lang: Language;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let resolving = false;
    const controller = new AbortController();
    let stop: (() => void) | undefined;
    const element = video.current;
    void (async () => {
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const reader = new BrowserQRCodeReader();
        const controls = await reader.decodeFromVideoDevice(
          undefined,
          element!,
          async (result) => {
            if (!result || cancelled || resolving) return;
            try {
              const url = new URL(result.getText(), window.location.origin);
              const m = url.pathname.match(/^\/customer\/([0-9a-f-]+)\/scan$/i);
              if (
                url.origin !== window.location.origin ||
                !m ||
                m[1] !== storeId
              )
                throw Error();
              resolving = true;
              const response = await fetch(`/api/customer/${storeId}/scan?token=${encodeURIComponent(url.searchParams.get("token") ?? "")}`, { cache: "no-store", signal: controller.signal });
              if (!response.ok) throw Error();
              const customer = await response.json();
              if (cancelled) return;
              cancelled = true;
              stop?.();
              setOpen(false);
              router.push(`/restaurant/${storeId}/customers/${customer.customerId}?lang=${lang}`);
            } catch {
              resolving = false;
              if (!cancelled) setError(text(lang, "invalidQr"));
            }
          },
        );
        stop = () => controls.stop();
        if (cancelled) controls.stop();
      } catch {
        if (!cancelled) setError(text(lang, "cameraError"));
      }
    })();
    return () => {
      cancelled = true;
      controller.abort();
      stop?.();
      const stream = element?.srcObject;
      if (stream instanceof MediaStream)
        stream.getTracks().forEach((t) => t.stop());
    };
  }, [open, storeId, lang, router]);
  return (
    <div className="rw-scanner">
      <button
        type="button"
        onClick={() => {
          setError("");
          setOpen((v) => !v);
        }}
      >
        {text(lang, open ? "close" : "scan")}
      </button>
      {open && (
        <div>
          <p>{text(lang, "cameraHelp")}</p>
          <video
            ref={video}
            muted
            playsInline
            aria-label={text(lang, "scan")}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="rw-error">
          {error}
        </p>
      )}
    </div>
  );
}
export function TrialButton({
  storeId,
  lang,
}: {
  storeId: string;
  lang: Language;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <>
      <button
        disabled={pending}
        onClick={async () => {
          setPending(true);
          try {
            const res = await fetch("/api/business", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "activate_subscription",
                storeId,
              }),
            });
            if (!res.ok) throw Error();
            router.refresh();
          } catch {
            setMessage(text(lang, "retry"));
          } finally {
            setPending(false);
          }
        }}
      >
        {text(lang, "trial")}
      </button>
      {message && <p role="alert">{message}</p>}
    </>
  );
}
