import assert from "node:assert/strict";
import { test } from "node:test";
import { walletIdentitySpec } from "../src/modules/customers/wallet";
import type { CustomerPortalData } from "../src/modules/customers/portal";

test("wallet passes contain customer identity and the existing QR, with no loyalty balances or rewards", () => {
  const card = { name: "Restaurant", display_name: "Member", phone: "12025550123", qr_token: "a".repeat(64), primary_color: "#426709", balance: "12345", total_earned: "98765", loyalty_kind: "stamps" } as CustomerPortalData["card"];
  const spec = walletIdentitySpec(card, "store", "https://example.com", "en", "data:image/png;base64,test");
  assert.equal(spec.logoText, "Restaurant");
  assert.equal(spec.primaryFields[0].value, "Member");
  assert.equal(spec.secondaryFields[0].value, "12025550123");
  assert.equal(spec.barcodeValue, `https://example.com/customer/store/scan?token=${card.qr_token}`);
  assert.equal(spec.barcodeFormat, "QR");
  assert.equal(spec.logoURL, "data:image/png;base64,test");
  assert.equal(spec.sharingProhibited, true);
  assert.doesNotMatch(JSON.stringify(spec), /12345|98765|points|stamps|balance|reward/i);
});
