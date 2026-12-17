import { test, expect } from "@playwright/test";

test("restaurant registration shows one mobile-friendly step and keeps values when going back",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto("/register?lang=ar");
  await expect(page).toHaveURL(/\/restaurant\/register\?lang=ar/);
  await expect(page.getByRole("radio")).toHaveCount(0);
  await expect(page.locator(".rw-wizard input:visible")).toHaveCount(3);
  await expect(page.getByRole("heading",{name:"حساب المالك",exact:true})).toBeVisible();
  await page.getByRole("button",{name:"التالي",exact:true}).click();
  await expect(page.getByRole("heading",{name:"حساب المالك",exact:true})).toBeVisible();
  await page.getByLabel("اسم المالك",{exact:true}).fill("مالك تجريبي");
  await page.getByLabel("البريد الإلكتروني",{exact:true}).fill("mobile-wizard@example.test");
  await page.getByLabel("كلمة المرور الأولية",{exact:true}).fill("Mobile wizard password 42!");
  await page.getByRole("button",{name:"التالي",exact:true}).click();
  await expect(page.getByRole("heading",{name:"بيانات المطعم",exact:true})).toBeVisible();
  await expect(page.getByLabel("اسم المالك",{exact:true})).not.toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  await page.getByLabel("اسم المطعم",{exact:true}).fill("مطعم تجريبي");
  await page.getByRole("button",{name:"السابق",exact:true}).click();
  await expect(page.getByLabel("البريد الإلكتروني",{exact:true})).toHaveValue("mobile-wizard@example.test");
  await page.getByRole("button",{name:"التالي",exact:true}).click();
  await expect(page.getByLabel("اسم المطعم",{exact:true})).toHaveValue("مطعم تجريبي");
  await page.screenshot({path:".local/registration-wizard-mobile.png",fullPage:true});
});
