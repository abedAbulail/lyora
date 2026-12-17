import assert from "node:assert/strict";
import { test } from "node:test";
import { restaurantTheme } from "../src/lib/restaurant-theme";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255).map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}
function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }

test("saved colors remain exact while text and links stay readable for light, dark, and identical colors", () => {
  for (const primary of ["#ffffff", "#000000", "#f4b400", "#4a0086", "#777777", "#168057"]) {
    for (const secondary of ["#ffffff", "#000000", "#efdeff", "#777777", primary]) {
      const theme = restaurantTheme({ primary_color: primary, secondary_color: secondary }) as Record<string, string>;
      assert.equal(theme["--brand-primary"], primary);
      assert.equal(theme["--brand-light"], secondary);
      assert.ok(contrast(theme["--brand-primary"], theme["--brand-on-primary"]) >= 4.5, `button text: ${primary}`);
      assert.ok(contrast(theme["--brand-sidebar-shade"], theme["--brand-on-primary"]) >= 4.5, `sidebar text: ${primary}`);
      assert.ok(contrast(theme["--brand-surface"], theme["--brand-link"]) >= 4.5, `links: ${primary}/${secondary}`);
      assert.ok(contrast(theme["--brand-surface"], theme["--brand-deep"]) >= 4.5, `body text: ${secondary}`);
    }
  }
});

test("invalid saved colors fall back to the application palette", () => {
  const theme = restaurantTheme({ primary_color: "url(example)", secondary_color: null }) as Record<string, string>;
  assert.equal(theme["--brand-primary"], "#4a0086");
  assert.equal(theme["--brand-light"], "#efdeff");
});

test("an explicit text color is used exactly while action-button foregrounds remain independent", () => {
  const theme = restaurantTheme({ primary_color: "#426709", secondary_color: "#ffffff", text_color: "#334155" }) as Record<string, string>;
  assert.equal(theme["--brand-deep"], "#334155");
  assert.equal(theme["--brand-link"], "#334155");
  assert.ok(contrast(theme["--brand-primary"], theme["--brand-on-primary"]) >= 4.5);
});
