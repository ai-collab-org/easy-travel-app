import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGuests,
  checkoutReturn,
  digitsOnly,
  validEmail,
  validateTraveller,
} from "../lib/booking.ts";

test("email validation", () => {
  assert.equal(validEmail("ame@example.com"), true);
  assert.equal(validEmail(" ame@example.com "), true);
  assert.equal(validEmail("not-an-email"), false);
  assert.equal(validEmail("a@b"), false);
  assert.equal(validEmail(""), false);
});

test("stripe return is read only from the return and cancel markers", () => {
  assert.deepEqual(checkoutReturn("?plan=abc&checkout=return&session_id=cs_test_123"), {
    kind: "return",
    sessionId: "cs_test_123",
  });
  assert.deepEqual(checkoutReturn("?plan=abc&checkout=cancel"), { kind: "cancel" });
  assert.equal(checkoutReturn("?plan=abc"), null);
  assert.equal(checkoutReturn("?plan=abc&checkout=return"), null);
  assert.equal(checkoutReturn("?checkout=return&session_id=not-a-session"), null);
  assert.equal(checkoutReturn("?checkout=return&session_id="), null);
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
