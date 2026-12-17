import { test, expect } from "@playwright/test";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import QRCode from "qrcode";
import { Client } from "pg";

test("restaurant registration, staff, safe loyalty, rewards, bilingual settings, QR camera and isolation", async ({
  page,
  browser,
}) => {
  test.setTimeout(180000);
  page.setDefaultTimeout(15000);
  const origin = process.env.AUTH_URL!;
  const suffix = Date.now();
  const mail = `restaurant-${suffix}@example.test`;
  const password = "Restaurant password secure 42!";
  const staffMail = `staff-${suffix}@example.test`;
  const staffPassword = "Employee secure password 42!";
  const name = `QA Loyalty ${suffix}`;
  const ownerDb = new Client({
    connectionString: process.env.MIGRATION_DATABASE_URL,
  });
  await ownerDb.connect();
  let storeId: string | undefined;
  let secondStore: string | undefined;
  const post = (id: string, data: Record<string, unknown>) =>
    page.request.post(`/api/restaurants/${id}/manage`, {
      headers: { Origin: origin },
      data,
    });
  try {
    await page.goto("/register?lang=en");
    await expect(page).toHaveURL(/\/restaurant\/register\?lang=en/);
    await expect(page.getByRole("radio")).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Create restaurant account" }),
    ).toBeVisible();
    await expect(page.getByLabel("Restaurant name",{exact:true})).not.toBeVisible();
    await page.getByRole("button",{name:"Next",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Owner account",exact:true})).toBeVisible();
    await page
      .getByLabel("Owner name", { exact: true })
      .fill("QA Restaurant Owner");
    await page.getByLabel("Email address", { exact: true }).fill(mail);
    await page.getByLabel("Initial password", { exact: true }).fill(password);
    await page.getByRole("button",{name:"Next",exact:true}).click();
    await expect(page.getByRole("heading",{name:"Your restaurant",exact:true})).toBeVisible();
    await page.getByRole("button",{name:"Back",exact:true}).click();
    await expect(page.getByLabel("Email address",{exact:true})).toHaveValue(mail);
    await page.getByRole("button",{name:"Next",exact:true}).click();
    await page.getByLabel("Restaurant name", { exact: true }).fill(name);
    await page.getByLabel("Phone number", { exact: true }).fill("02012345678");
    await page
      .getByLabel("Restaurant address", { exact: true })
      .fill("Cairo, Test street");
    await page.getByText("Logo and colors — optional",{exact:true}).click();
    await page.getByLabel("Primary color", { exact: true }).fill("#245566");
    await page.getByLabel("Secondary color", { exact: true }).fill("#f1f5f7");
    const logo = await QRCode.toBuffer("Logo test");
    await page.getByLabel("Restaurant logo",{exact:true}).setInputFiles({name:"logo.png",mimeType:"image/png",buffer:logo});
    await expect(page.getByAltText("Restaurant logo")).toBeVisible();
    await page.getByRole("button",{name:"Next",exact:true}).click();
    await page.getByLabel("Units earned", { exact: true }).fill("2");
    await page.getByLabel("Per purchase amount", { exact: true }).fill("10");
    await page.getByRole("button",{name:"Next",exact:true}).click();
    await page.getByLabel("Reward name", { exact: true }).fill("Free Coffee");
    await page.getByLabel("Required units", { exact: true }).fill("5");
    await page
      .getByRole("button", { name: "Create restaurant account", exact: true })
      .click();
    const files = await readdir(resolve(".local/mail"));
    for (const file of files) {
      const m = JSON.parse(
        await readFile(resolve(".local/mail", file), "utf8"),
      );
      expect(m.to===mail && m.purpose==="verify").toBe(false);
    }
    await expect(page).toHaveURL(/\/restaurant\/[0-9a-f-]+/);
    storeId = page.url().split("/restaurant/")[1].split("?")[0];
    await expect(
      page.getByRole("heading", { name: "Dashboard", exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Activate 30-day trial" }).click();
    await expect(
      page.getByRole("button", { name: "Activate 30-day trial" }),
    ).toHaveCount(0);
    await page.goto(`/restaurant/${storeId}/employees?lang=en`);
    await page.getByLabel("Name", { exact: true }).fill("Cashier One");
    await page.getByLabel("Phone number", { exact: true }).fill("01012345678");
    await page.getByLabel("Email address", { exact: true }).fill(staffMail);
    await page
      .getByLabel("Initial password", { exact: true })
      .fill(staffPassword);
    await page.getByLabel("Deduct points or stamps", { exact: true }).uncheck();
    await page
      .getByRole("button", { name: "Add employee", exact: true })
      .click();
    await expect(page.getByText(staffMail, { exact: false })).toBeVisible();
    const staff = (
      await (
        await page.request.get(`/api/restaurants/${storeId}/employees`)
      ).json()
    ).rows[0];
    expect(staff.email).toBe(staffMail);
    const staffContext = await browser.newContext({ baseURL: origin });
    const staffPage = await staffContext.newPage();
    await staffPage.goto("/restaurant/login?lang=en");
    await staffPage
      .getByLabel("Email address", { exact: true })
      .fill(staffMail);
    await staffPage.getByLabel("Password", { exact: true }).fill(staffPassword);
    await staffPage
      .getByRole("button", { name: "Sign in", exact: true })
      .click();
    await expect(staffPage).toHaveURL(new RegExp("/restaurant/" + storeId));
    for (const resource of ["employees"])
      expect(
        (
          await staffPage.request.get(`/api/restaurants/${storeId}/${resource}`)
        ).status(),
      ).toBe(403);
    expect(
      (await staffPage.request.get("/api/admin/businesses")).status(),
    ).toBe(403);
    await staffPage.goto(`/restaurant/${storeId}/settings?lang=en`);
    await expect(
      staffPage.getByRole("heading", { name: "Settings", exact: true }),
    ).toHaveCount(0);
    await page.goto(`/restaurant/${storeId}/customers?lang=en`);
    await page.getByLabel("Name", { exact: true }).fill("Loyal Customer");
    await page
      .getByLabel("Phone number", { exact: true })
      .fill("+20 155 123 4567");
    await page
      .getByRole("button", { name: "Register customer", exact: true })
      .click();
    await expect(page).toHaveURL(/\/customers\/[0-9a-f-]+/);
    const customerId = page.url().split("/customers/")[1].split("?")[0];
    await expect(page.getByAltText("Customer QR code")).toBeVisible();
    const customer = (
      await (
        await page.request.get(
          `/api/restaurants/${storeId}/customers?customerId=${customerId}`,
        )
      ).json()
    ).rows[0];
    const accountId = customer.account_id;
    await page.getByLabel("Purchase amount", { exact: true }).fill("55");
    await page
      .getByRole("button", { name: "Record purchase", exact: true })
      .click();
    await expect(page.locator(".rw-balance")).toContainText("10");
    const deny = await staffPage.request.post(
      `/api/restaurants/${storeId}/manage`,
      {
        headers: { Origin: origin },
        data: {
          action: "deduct",
          accountId,
          amount: 1,
          note: "Unauthorized",
          requestKey: randomUUID(),
        },
      },
    );
    expect(deny.status()).toBe(403);
    const deduction = page.locator("form").filter({
      has: page.getByRole("button", { name: "Deduct units", exact: true }),
    });
    await deduction.getByLabel("Units", { exact: true }).fill("3");
    await deduction
      .getByLabel("Reason for deduction", { exact: true })
      .fill("Receipt correction");
    await deduction
      .getByRole("button", { name: "Deduct units", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.locator(".rw-balance")).toContainText("10");
    await deduction
      .getByRole("button", { name: "Deduct units", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm action", exact: true })
      .click();
    await expect(page.locator(".rw-balance")).toContainText("7");
    await page
      .getByRole("button", { name: "Redeem reward", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm action", exact: true })
      .click();
    await expect(page.locator(".rw-balance")).toContainText("2");
    const concurrent = await Promise.all(
      [1, 2].map(() =>
        post(storeId!, {
          action: "deduct",
          accountId,
          amount: 2,
          note: "Concurrent check",
          requestKey: randomUUID(),
        }),
      ),
    );
    expect(concurrent.map((r) => r.status()).sort()).toEqual([200, 400]);
    const replay = {
      action: "earn",
      accountId,
      amount: 20,
      requestKey: randomUUID(),
    };
    expect((await post(storeId, replay)).status()).toBe(200);
    expect((await post(storeId, replay)).status()).toBe(200);
    const current = (
      await (
        await page.request.get(
          `/api/restaurants/${storeId}/customers?customerId=${customerId}`,
        )
      ).json()
    ).rows[0];
    expect(current.balance).toBe("20");
    await page.goto(
      `/restaurant/${storeId}/customers?lang=en&q=${encodeURIComponent("+20 155 123 4567")}`,
    );
    await expect(
      page.getByText("Loyal Customer", { exact: true }),
    ).toBeVisible();
    const stats = await (
      await page.request.get(`/api/restaurants/${storeId}/stats`)
    ).json();
    expect(stats.counts.customers).toBe(1);
    expect(stats.counts.earnedToday).toBe("30");
    expect(stats.counts.redeemedToday).toBe("5");
    expect(stats.counts.deductedToday).toBe("5");
    expect(stats.counts.customersToday).toBe(1);
    expect(stats.top.name).toBe("Loyal Customer");
    const actual = await ownerDb.query(
      "SELECT sum(amount)::text AS balance FROM loyalty_entries WHERE store_id=$1 AND account_id=$2",
      [storeId, accountId],
    );
    expect(actual.rows[0].balance).toBe("20");
    await page.goto(`/restaurant/${storeId}/rewards?lang=en`);
    const create = page.locator("form").filter({
      has: page.getByRole("button", { name: "Create reward", exact: true }),
    });
    await create.getByLabel("Reward name", { exact: true }).fill("Dessert");
    await create.getByLabel("Required units", { exact: true }).fill("8");
    await create
      .getByRole("button", { name: "Create reward", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Dessert", exact: true }),
    ).toBeVisible();
    const rewardCard = page.locator(".rw-card").filter({
      has: page.getByRole("heading", { name: "Dessert", exact: true }),
    });
    await rewardCard
      .getByLabel("Reward name", { exact: true })
      .fill("Updated Dessert");
    await rewardCard.getByLabel("Required units", { exact: true }).fill("9");
    await rewardCard
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Updated Dessert", exact: true }),
    ).toBeVisible();
    const updatedCard = page.locator(".rw-card").filter({
      has: page.getByRole("heading", {
        name: "Updated Dessert",
        exact: true,
      }),
    });
    await updatedCard
      .getByRole("button", { name: "Delete reward", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Confirm action", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Updated Dessert", exact: true }),
    ).toHaveCount(0);
    await page.goto(`/restaurant/${storeId}/settings?lang=en`);
    await page
      .getByLabel("Restaurant name", { exact: true })
      .fill(name + " Updated");
    await page.getByLabel("Units earned", { exact: true }).fill("3");
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(page.getByRole("status")).toContainText("Saved");
    await page.goto(`/restaurant/${storeId}?lang=ar`);
    await expect(
      page.getByRole("heading", { name: "لوحة التحكم", exact: true }),
    ).toBeVisible();
    expect(await page.locator(".rw-root").getAttribute("dir")).toBe("rtl");
    await page.goto(`/restaurant/${storeId}/customers?lang=en`);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(
      page.getByRole("heading", { name: "Customers & Loyalty", exact: true }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // Decode a real generated QR from a camera-like canvas stream, using the production decoder.
    const qrToken = (await ownerDb.query("SELECT qr_token FROM customers WHERE store_id=$1 AND id=$2", [storeId,customerId])).rows[0].qr_token;
    const qr = await QRCode.toDataURL(
      `${origin}/customer/${storeId}/scan?token=${qrToken}`,
      { width: 500, margin: 4 },
    );
    await page.evaluate(async (data) => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 640;
      const image = new Image();
      image.src = data;
      await image.decode();
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 640, 640);
      ctx.drawImage(image, 70, 70, 500, 500);
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        configurable: true,
        value: async () => {
          const stream = canvas.captureStream(10);
          setInterval(() => ctx.drawImage(image, 70, 70, 500, 500), 100);
          return stream;
        },
      });
    }, qr);
    await page
      .getByRole("button", { name: "Scan customer QR", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp("/customers/" + customerId), {
      timeout: 20000,
    });
    await page.goto(`/restaurant/${storeId}/customers?lang=en`);
    await page.evaluate(() => {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        configurable: true,
        value: async () => {
          throw new DOMException("Denied", "NotAllowedError");
        },
      });
    });
    await page
      .getByRole("button", { name: "Scan customer QR", exact: true })
      .click();
    await expect(page.locator(".rw-scanner").getByRole("alert")).toContainText(
      "Camera unavailable",
    );
    await page
      .getByRole("button", { name: "Close camera", exact: true })
      .click();
    await page.goto(`/restaurant/${storeId}?lang=en`);
    await expect(
      page.getByRole("heading", { name: "Dashboard", exact: true }),
    ).toBeVisible();
    await page.waitForLoadState("networkidle");
    await page.screenshot({
      path: ".local/restaurant-mobile.png",
      fullPage: true,
    });
    await page.setViewportSize({ width: 768, height: 1024 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.screenshot({
      path: ".local/restaurant-desktop.png",
      fullPage: true,
    });
    // A separate stamps program uses the same ledger without exposing its customers to staff from the first restaurant.
    const s = {
      name: name + " Stamps",
      kind: "stamps",
      phone: "12345",
      address: "Cairo",
      logo: "",
      primaryColor: "#18181b",
      secondaryColor: "#f4f4f5",
      earningMode: "visit",
      earnUnits: 3,
      spendAmount: 1,
      timezone: "Africa/Cairo",
      rewards: [{ name: "Stamp gift", cost: 2, image: "" }],
    };
    const made = await post("new", { action: "create", settings: s });
    expect(made.status()).toBe(200);
    secondStore = (await made.json()).storeId;
    expect(
      (
        await page.request.post("/api/business", {
          headers: { Origin: origin },
          data: { action: "activate_subscription", storeId: secondStore },
        })
      ).status(),
    ).toBe(200);
    const sc = await post(secondStore!, {
      action: "customer",
      name: "Stamp Customer",
      phone: "201551234567",
    });
    const stampCustomer = (await sc.json()).customerId;
    const stampAccount = (
      await (
        await page.request.get(
          `/api/restaurants/${secondStore}/customers?customerId=${stampCustomer}`,
        )
      ).json()
    ).rows[0].account_id;
    expect(
      (
        await post(secondStore!, {
          action: "earn",
          accountId: stampAccount,
          amount: 3,
          requestKey: randomUUID(),
        })
      ).status(),
    ).toBe(200);
    expect(
      (
        await staffPage.request.get(`/api/restaurants/${secondStore}/customers`)
      ).status(),
    ).toBe(403);
    const log = (
      await (
        await page.request.get(`/api/restaurants/${storeId}/activity`)
      ).json()
    ).rows;
    expect(
      log.some(
        (r: { action: string }) => r.action === "loyalty_entries.insert",
      ),
    ).toBe(true);
    await page.goto(`/restaurant/${storeId}/employees?lang=en`);
    await page.locator("summary").filter({ hasText: staffMail }).click();
    const edit = page.locator("form").filter({
      has: page.getByRole("button", { name: "Save changes", exact: true }),
    });
    await edit.getByLabel("Name", { exact: true }).fill("Senior Cashier");
    await edit.getByRole("combobox").selectOption("false");
    await edit
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    await expect(
      page.getByText("Senior Cashier", { exact: true }),
    ).toBeVisible();
    expect(
      (
        await staffPage.request.get(`/api/restaurants/${storeId}/context`)
      ).status(),
    ).toBe(403);
    await staffContext.close();
    await page.getByRole("button", { name: "Logout", exact: true }).click();
    await expect(page).toHaveURL(/\/login/);
  } finally {
    for (const id of [storeId, secondStore].filter(Boolean))
      await ownerDb.query(
        "UPDATE stores SET status='archived',deleted_at=coalesce(deleted_at,now()) WHERE id=$1",
        [id],
      );
    await ownerDb.end();
  }
});
