import assert from "node:assert/strict";
import { test } from "node:test";
import { internationalCustomerPhone } from "../src/lib/customer-phone";

test("local phone numbers use the selected country's calling code and trunk-prefix rules", () => {
  assert.equal(internationalCustomerPhone("0594 435 027", "PS"), "+970594435027");
  assert.equal(internationalCustomerPhone("0100 123 4567", "EG"), "+201001234567");
  assert.equal(internationalCustomerPhone("050 123 4567", "AE"), "+971501234567");
  assert.equal(internationalCustomerPhone("020 7946 0018", "GB"), "+442079460018");
  assert.equal(internationalCustomerPhone("02 3661 8300", "IT"), "+390236618300");
});

test("pasted international numbers keep their prefix and invalid input is not turned into an account number", () => {
  assert.equal(internationalCustomerPhone("+20 100 123 4567", "PS"), "+201001234567");
  assert.equal(internationalCustomerPhone("00970 594 435 027", "EG"), "+970594435027");
  assert.equal(internationalCustomerPhone("", "PS"), "");
  assert.equal(internationalCustomerPhone("call me tomorrow", "PS"), "");
});
