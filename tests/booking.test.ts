import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGuests,
  digitsOnly,
  splitExpiry,
  validEmail,
  validateCard,
  validateTraveller,
} from "../lib/booking.ts";

const now = new Date("2026-06-15T00:00:00Z");

test("email validation", () => {
  assert.equal(validEmail("ame@example.com"), true);
  assert.equal(validEmail(" ame@example.com "), true);
  assert.equal(validEmail("not-an-email"), false);
  assert.equal(validEmail("a@b"), false);
  assert.equal(validEmail(""), false);
});

test("card validation", () => {
  const good = {
    number: "4242 4242 4242 4242",
    cvc: "123",
    expiryMonth: "12",
    expiryYear: "2030",
  };
  assert.equal(validateCard(good, now), null);
  assert.equal(
    validateCard({ ...good, number: "4242" }, now),
    "Enter a valid card number.",
  );
  assert.equal(
    validateCard({ ...good, cvc: "12" }, now),
    "Enter the 3 or 4 digit security code.",
  );
  assert.equal(
    validateCard({ ...good, expiryMonth: "13" }, now),
    "Enter a valid expiry month.",
  );
  assert.equal(
    validateCard({ ...good, expiryYear: "2025" }, now),
    "That card has expired.",
  );
  assert.equal(
    validateCard({ ...good, expiryYear: "2026", expiryMonth: "5" }, now),
    "That card has expired.",
  );
});

test("expiry parsing accepts MM/YY and MM/YYYY", () => {
  assert.deepEqual(splitExpiry("12/30"), { month: "12", year: "2030" });
  assert.deepEqual(splitExpiry("122030"), { month: "12", year: "2030" });
  assert.deepEqual(splitExpiry("3/30"), { month: "03", year: "2030" });
  assert.deepEqual(splitExpiry("abc"), { month: "", year: "" });
});

test("traveller validation requires name, email and phone", () => {
  const good = {
    firstName: "Ame",
    lastName: "Rao",
    email: "ame@example.com",
    phone: "9876543210",
  };
  assert.equal(validateTraveller(good), null);
  assert.equal(
    validateTraveller({ ...good, firstName: " " }),
    "Enter the traveller's first and last name.",
  );
  assert.equal(
    validateTraveller({ ...good, email: "nope" }),
    "Enter a valid email address.",
  );
  assert.equal(
    validateTraveller({ ...good, phone: "12" }),
    "Enter a valid phone number.",
  );
});

test("guests are one per room with the same traveller details", () => {
  const guests = buildGuests(
    {
      firstName: " Ame ",
      lastName: " Rao ",
      email: " ame@example.com ",
      phone: "9876543210",
    },
    3,
  );
  assert.equal(guests.length, 3);
  assert.deepEqual(guests[2], {
    occupancyNumber: 3,
    firstName: "Ame",
    lastName: "Rao",
    email: "ame@example.com",
  });
  assert.equal(buildGuests({ firstName: "A", lastName: "B", email: "a@b.co", phone: "123456" }, 9).length, 5);
});

test("digitsOnly strips spaces and letters", () => {
  assert.equal(digitsOnly("4242 4242-abc"), "42424242");
});
