export const MAX_CHAT_MESSAGE_LENGTH = 500;

export function validateChatMessage(message: string): string | null {
  const trimmed = message.trim();
  if (!trimmed) return "Type a message.";
  if (trimmed.length > MAX_CHAT_MESSAGE_LENGTH) {
    return `The message must be at most ${MAX_CHAT_MESSAGE_LENGTH} characters.`;
  }
  return null;
}
