import { test, expect } from "@playwright/test";
import { Client } from "pg";
import { randomUUID } from "node:crypto";

test("complete admin workflow, live statistics, access control, exports and responsive layout", async ({
  page,
  playwright,
}) => {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  expect(
    email && password,
    "Admin credentials must be configured",
  ).toBeTruthy();
  const origin = process.env.AUTH_URL!;
  const anon = await playwright.request.newContext({ baseURL: origin });
  for (const path of [
    "businesses",
    "employees",
    "subscriptions",
    "payments",
    "activity",
    "accounts",
    "operations",
    "dashboard",
    "export?dataset=businesses&format=csv",
  ])
    expect((await anon.get("/api/admin/" + path)).status()).toBe(401);
  // A streamed Next.js response may carry its redirect in the response body.
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(
    page.getByRole("heading", { name: "Platform overview" }),
  ).toHaveCount(0);
  await page.goto("/admin/login");
  await page.getByLabel("Email", { exact: true }).fill(email!);
  await page.getByLabel("Password", { exact: true }).fill(password!);
  await page.getByRole("button", { name: "Sign in to admin" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(
    page.getByRole("heading", { name: "Platform overview" }),
  ).toBeVisible();
  const resources = [
    "businesses",
    "employees",
    "subscriptions",
    "payments",
    "activity",
    "accounts",
    "operations",
  ];
  for (const resource of resources) {
    const res = await page.request.get("/api/admin/" + resource);
    expect(res.status(), resource).toBe(200);
    expect((await res.json()).rows).toBeInstanceOf(Array);
  }
  const ownerDb = new Client({
    connectionString: process.env.MIGRATION_DATABASE_URL,
  });
  await ownerDb.connect();
  const suffix = Date.now();
  const businessName = `QA Business ${suffix}`;
  const ownerEmail = `qa-${suffix}@example.test`;
  const ownerPassword = "Owner test password 42!";
  let id: string | undefined;
  let employeeId: string | undefined;
  try {
    const stats = await (await page.request.get("/api/admin/dashboard")).json();
    const actual = await ownerDb.query(
      "SELECT count(*)::int AS total,count(*) FILTER(WHERE status='active')::int AS active,count(*) FILTER(WHERE status='suspended')::int AS suspended FROM stores WHERE deleted_at IS NULL",
    );
    expect(stats.counts.Businesses).toBe(actual.rows[0].total);
    expect(stats.counts["Active businesses"]).toBe(actual.rows[0].active);
    expect(stats.counts["Suspended businesses"]).toBe(actual.rows[0].suspended);
    await page.goto("/admin/businesses/new");
    await page.getByLabel("Business name", { exact: true }).fill(businessName);
    await page
      .getByLabel("Business type", { exact: true })
      .selectOption("store");
    await page.getByLabel("Owner name", { exact: true }).fill("QA Owner");
    await page.getByLabel("Owner email", { exact: true }).fill(ownerEmail);
    await page
      .getByLabel("Initial owner password (12+ characters)", { exact: true })
      .fill(ownerPassword);
    await page
      .getByRole("button", { name: "Create business", exact: true })
      .click();
    await expect(page).toHaveURL(/\/admin\/businesses\/[0-9a-f-]+$/);
    id = page.url().split("/").at(-1)!;
    await expect(
      page.getByRole("heading", { name: businessName, exact: true }),
    ).toBeVisible();
    const owner = await playwright.request.newContext({ baseURL: origin });
    const login = await owner.post("/api/auth/sign-in/email", {
      headers: { Origin: origin },
      data: { email: ownerEmail, password: ownerPassword },
    });
    expect(login.status()).toBe(200);
    for (const resource of [
      ...resources,
      "dashboard",
      "export?dataset=payments&format=pdf",
    ])
      expect((await owner.get("/api/admin/" + resource)).status()).toBe(403);
    expect(
      (
        await owner.post("/api/admin/manage", {
          headers: { Origin: origin },
          data: { action: "delete", storeId: id },
        })
      ).status(),
    ).toBe(403);
    expect((await owner.get("/api/stores/" + id)).status()).toBe(200);
    await owner.dispose();
    expect(
      (
        await page.request.post("/api/admin/manage", {
          headers: { Origin: "https://invalid.example" },
          data: { action: "delete", storeId: id },
        })
      ).status(),
    ).toBe(403);
    expect(
      (
        await page.request.post("/api/admin/manage", {
          headers: { Origin: origin },
          data: { action: "subscription", storeId: id, price: -1 },
        })
      ).status(),
    ).toBe(400);
    await page
      .getByLabel("Business name", { exact: true })
      .fill(businessName + " Edited");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByRole("heading", {
        name: businessName + " Edited",
        exact: true,
      }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Suspend account", exact: true })
      .click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Activate account", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Activate account", exact: true })
      .click();
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Suspend account", exact: true }),
    ).toBeVisible();
    employeeId = randomUUID();
    await ownerDb.query(
      "INSERT INTO auth_users(id,name,email,email_verified) VALUES($1,$2,$3,true)",
      [employeeId, "QA Employee", `employee-${suffix}@example.test`],
    );
    await ownerDb.query(
      "INSERT INTO store_memberships(store_id,user_id,role) VALUES($1,$2,'employee')",
      [id, employeeId],
    );
    const starts = new Date(Date.now() - 2 * 86400000).toISOString();
    const ends = new Date(Date.now() + 28 * 86400000).toISOString();
    const due = new Date(Date.now() - 86400000).toISOString();
    await page.getByLabel("Plan name", { exact: true }).fill("QA Monthly");
    await page
      .getByLabel("State (expiration calculated)", { exact: true })
      .selectOption("active");
    await page.getByLabel("Cycle price", { exact: true }).fill("200");
    await page
      .getByLabel("Start date (UTC)", { exact: true })
      .fill(starts.slice(0, 16));
    await page
      .getByLabel("Expiration (UTC)", { exact: true })
      .fill(ends.slice(0, 16));
    await page
      .getByLabel("Payment due (required for paid plans)", { exact: true })
      .fill(due.slice(0, 16));
    await page
      .getByRole("button", { name: "Save subscription", exact: true })
      .click();
    const savePlan = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/manage") &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    expect((await savePlan).status()).toBe(200);
    let subscription = (
      await (
        await page.request.get("/api/admin/subscriptions?storeId=" + id)
      ).json()
    ).rows[0];
    expect(subscription.overdue).toBe(true);
    expect(subscription.payment_status).toBe("unpaid");
    expect(subscription.subscription_status).toBe("active");
    await page.reload();
    await page.getByLabel("Amount (EGP)", { exact: true }).fill("200");
    await page
      .getByLabel("Receipt / transfer reference", { exact: true })
      .fill(`qa-receipt-${suffix}`);
    await page
      .getByRole("button", { name: "Record payment", exact: true })
      .click();
    const savePayment = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/manage") &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    expect((await savePayment).status()).toBe(200);
    subscription = (
      await (
        await page.request.get("/api/admin/subscriptions?storeId=" + id)
      ).json()
    ).rows[0];
    expect(subscription.payment_status).toBe("paid");
    expect(subscription.overdue).toBe(false);
    const statAfter = await (
      await page.request.get("/api/admin/dashboard")
    ).json();
    const mrrActual = await ownerDb.query(
      "SELECT coalesce(sum(price/interval_months),0)::numeric AS mrr FROM store_subscriptions sub JOIN stores s ON s.id=sub.store_id WHERE sub.status='active' AND sub.expires_at>now() AND s.deleted_at IS NULL AND sub.currency='EGP'",
    );
    expect(
      Number(
        statAfter.currencies.find(
          (c: { currency: string }) => c.currency === "EGP",
        ).mrr,
      ),
    ).toBe(Number(mrrActual.rows[0].mrr));
    const employeeRows = (
      await (
        await page.request.get("/api/admin/employees?storeId=" + id)
      ).json()
    ).rows;
    expect(employeeRows[0].name).toBe("QA Employee");
    const filtered = await (
      await page.request.get(
        "/api/admin/businesses?q=" +
          suffix +
          "&status=active&type=store&sort=name&direction=asc&pageSize=1",
      )
    ).json();
    expect(filtered.total).toBe(1);
    expect(filtered.rows[0].id).toBe(id);
    expect(
      (
        await (
          await page.request.get(
            "/api/admin/businesses?q=nonexistent-" + suffix,
          )
        ).json()
      ).total,
    ).toBe(0);
    const paginated = await (
      await page.request.get("/api/admin/businesses?pageSize=1&page=2")
    ).json();
    expect(paginated.rows.length).toBeLessThanOrEqual(1);
    for (const kind of [
      "businesses",
      "employees",
      "subscriptions",
      "payments",
      "activity",
      "dashboard",
    ])
      for (const format of ["csv", "xlsx", "pdf"]) {
        const res = await page.request.get(
          `/api/admin/export?dataset=${kind}&format=${format}&storeId=${id}`,
        );
        expect(res.status(), `${kind} ${format}`).toBe(200);
        const content = await res.body();
        expect(content.length).toBeGreaterThan(100);
        if (format === "pdf")
          expect(content.subarray(0, 5).toString()).toBe("%PDF-");
        if (format === "xlsx")
          expect(content.subarray(0, 2).toString()).toBe("PK");
        if (format === "csv" && kind === "businesses") {
          expect(content.toString()).toContain(businessName);
          expect(content.toString()).not.toContain("nonexistent-");
        }
      }
    for (const path of [
      "/admin",
      "/admin/businesses",
      "/admin/employees",
      "/admin/subscriptions",
      "/admin/payments",
      "/admin/activity",
      "/admin/reports",
      "/admin/settings",
      "/admin/subscriptions/" + id,
    ]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText("Unable to load this view")).toHaveCount(0);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Platform overview" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: ".local/admin-mobile.png", fullPage: true });
    await page.goto("/admin/businesses");
    await expect(
      page.getByRole("heading", { name: "Businesses", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Platform overview" }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: ".local/admin-desktop.png", fullPage: true });
    await page.goto("/admin/businesses/" + id);
    await page
      .getByRole("button", { name: "Delete business", exact: true })
      .click();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Delete business", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Delete business", exact: true })
      .click();
    const deletion = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/admin/manage") &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Confirm", exact: true }).click();
    expect((await deletion).status()).toBe(200);
    await expect(
      page.getByRole("button", { name: "Delete business", exact: true }),
    ).toHaveCount(0);
    const closed = await ownerDb.query(
      "SELECT status,deleted_at FROM stores WHERE id=$1",
      [id],
    );
    expect(closed.rows[0].status).toBe("archived");
    expect(closed.rows[0].deleted_at).toBeTruthy();
    expect(
      (
        await (
          await page.request.get("/api/admin/payments?storeId=" + id)
        ).json()
      ).total,
    ).toBe(1);
    expect(
      (
        await (
          await page.request.get("/api/admin/activity?storeId=" + id)
        ).json()
      ).total,
    ).toBeGreaterThan(5);
    await page.getByRole("button", { name: "Logout" }).click();
    await expect(page).toHaveURL(/\/admin\/login/);
    expect((await page.request.get("/api/admin/businesses")).status()).toBe(
      401,
    );
  } finally {
    // Preserve audit and financial fixtures; close any unfinished test business.
    if (id)
      await ownerDb.query(
        "UPDATE stores SET status='archived',deleted_at=coalesce(deleted_at,now()) WHERE id=$1",
        [id],
      );
    if (employeeId && id)
      await ownerDb.query(
        "DELETE FROM store_memberships WHERE store_id=$1 AND user_id=$2",
        [id, employeeId],
      );
    await ownerDb.end();
    await anon.dispose();
  }
});
