"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type Field = {
  name: string;
  label: string;
  type?: string;
  value?: string | number;
  required?: boolean;
  options?: string[];
  min?: number;
  max?: number;
  step?: string;
  maxLength?: number;
};
export function AdminForm({
  payload,
  fields = [],
  label = "Save changes",
  confirm,
  redirectTo,
}: {
  payload: Record<string, unknown>;
  fields?: Field[];
  label?: string;
  confirm?: string;
  redirectTo?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [values, setValues] = useState<Record<string, unknown> | null>(null);
  async function send(body: Record<string, unknown>) {
    setConfirmation(false);
    setPending(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await fetch("/api/admin/manage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? "Request failed.");
      setMessage("Saved successfully.");
      if (redirectTo) router.push(redirectTo);
      else if (result.id) router.push("/admin/businesses/" + result.id);
      router.refresh();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : "Unable to save.");
    } finally {
      setPending(false);
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body = { ...payload, ...Object.fromEntries(data) };
    for (const field of fields)
      if (field.type === "datetime-local" && body[field.name])
        body[field.name] = new Date(
          String(body[field.name]) + "Z",
        ).toISOString();
    if (confirm) {
      setValues(body);
      setConfirmation(true);
    } else void send(body);
  }
  return (
    <form onSubmit={submit} className={fields.length ? "ad-form" : "ad-inline"}>
      {fields.map((f) => (
        <label key={f.name}>
          {f.label}
          {f.options ? (
            <select
              name={f.name}
              aria-label={f.label}
              defaultValue={f.value}
              required={f.required ?? true}
            >
              {f.options.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          ) : (
            <input
              name={f.name}
              type={f.type ?? "text"}
              defaultValue={f.value}
              required={f.required ?? true}
              min={f.min}
              max={f.max}
              step={f.step}
              maxLength={
                f.maxLength ?? (f.type === "password" ? 128 : undefined)
              }
              minLength={f.type === "password" ? 12 : undefined}
              autoComplete={f.type === "password" ? "new-password" : undefined}
            />
          )}
        </label>
      ))}
      <button
        disabled={pending}
        className={payload.action === "delete" ? "ad-danger" : ""}
      >
        {pending ? "Saving…" : label}
      </button>
      {message && (
        <p className={failed ? "ad-error" : "ad-success"} role="status">
          {message}
        </p>
      )}
      {confirmation && (
        <dialog
          ref={(node) => {
            if (node && !node.open) node.showModal();
          }}
          onCancel={(event) => {
            event.preventDefault();
            setConfirmation(false);
          }}
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="ad-confirm-title"
          className="ad-dialog"
        >
          <h2 id="ad-confirm-title">Confirm action</h2>
          <p>{confirm}</p>
          <div className="ad-actions">
            <button
              type="button"
              autoFocus
              onClick={() => setConfirmation(false)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ad-danger"
              onClick={() => values && void send(values)}
            >
              Confirm
            </button>
          </div>
        </dialog>
      )}
    </form>
  );
}
export function AdminLogin() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    const fields = new FormData(event.currentTarget);
    try {
      const res = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: fields.get("email"),
          password: fields.get("password"),
        }),
      });
      if (!res.ok)
        throw new Error(
          "Unable to sign in. Check your credentials and account status.",
        );
      const check = await fetch("/api/admin/accounts?pageSize=1");
      if (!check.ok) {
        await fetch("/api/auth/sign-out", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        });
        throw new Error("This account does not have administrator access.");
      }
      window.location.replace("/admin");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to sign in.");
      setPending(false);
    }
  }
  return (
    <form className="ad-form" onSubmit={login}>
      <label>
        Email
        <input name="email" type="email" autoComplete="username" required />
      </label>
      <label>
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={128}
        />
      </label>
      {error && (
        <p role="alert" className="ad-error">
          {error}
        </p>
      )}
      <button disabled={pending}>
        {pending ? "Signing in…" : "Sign in to admin"}
      </button>
    </form>
  );
}
export function AdminLogout() {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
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
            window.location.replace("/admin/login");
          } catch {
            setError("Sign out failed. Try again.");
            setPending(false);
          }
        }}
      >
        {pending ? "Signing out…" : "↪  Logout"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
export function PasswordSettings() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  return (
    <form
      className="ad-form"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setPending(true);
        const fields = new FormData(form);
        try {
          const r = await fetch("/api/auth/change-password", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              ...Object.fromEntries(fields),
              revokeOtherSessions: true,
            }),
          });
          if (!r.ok)
            throw Error(
              "Unable to update password. Check your current password.",
            );
          setMessage("Password updated. Other sessions were revoked.");
          form.reset();
        } catch (e) {
          setMessage(
            e instanceof Error ? e.message : "Unable to update password.",
          );
        } finally {
          setPending(false);
        }
      }}
    >
      <label>
        Current password
        <input
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
      <label>
        New password
        <input
          name="newPassword"
          type="password"
          autoComplete="new-password"
          minLength={12}
          maxLength={128}
          required
        />
      </label>
      <button disabled={pending}>
        {pending ? "Updating…" : "Update password"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
