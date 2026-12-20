import assert from "node:assert/strict";
import test from "node:test";
import { MAX_CHAT_MESSAGE_LENGTH, validateChatMessage } from "../lib/chat.ts";

test("accepts a normal message", () => {
  assert.equal(validateChatMessage("make day 2 more relaxed"), null);
  assert.equal(validateChatMessage("  make day 2 more relaxed  "), null);
});

test("rejects an empty message", () => {
  assert.equal(validateChatMessage("   "), "Type a message.");
});

test("rejects a message longer than the cap", () => {
  assert.ok(validateChatMessage("x".repeat(MAX_CHAT_MESSAGE_LENGTH + 1)) !== null);
  assert.equal(validateChatMessage("x".repeat(MAX_CHAT_MESSAGE_LENGTH)), null);
});
