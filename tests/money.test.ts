import assert from "node:assert/strict";
import test from "node:test";
import { amountLabel, CURRENCIES, formatMoney, isCurrency } from "../lib/money.ts";

test("all five requested currencies are offered", () => {
  assert.deepEqual(
    CURRENCIES.map((c) => c.code),
    ["USD", "INR", "CAD", "AUD", "EUR"],
  );
});

test("money formats with the chosen currency", () => {
  assert.match(formatMoney(104392.89, "INR"), /₹/);
  assert.match(formatMoney(1598.86, "CAD"), /CA?\$/);
  assert.match(formatMoney(1688.11, "AUD"), /A\$/);
  assert.match(formatMoney(1026.46, "EUR"), /€/);
  assert.match(formatMoney(4492.96, "USD"), /\$/);
});

test("file labels use the ISO code, not a symbol the PDF font may lack", () => {
  assert.equal(amountLabel(104392.89, "INR", 2), "INR 104,392.89");
});

test("unknown currencies are refused", () => {
  assert.equal(isCurrency("INR"), true);
  assert.equal(isCurrency("JPY"), false);
});
