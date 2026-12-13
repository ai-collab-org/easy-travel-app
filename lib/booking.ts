export type TravellerInput = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
};

export type Guest = {
  occupancyNumber: number;
  firstName: string;
  lastName: string;
  email: string;
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function validEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

export function validateTraveller(input: TravellerInput): string | null {
  if (!input.firstName.trim() || !input.lastName.trim()) {
    return "Enter the traveller's first and last name.";
  }
  if (!validEmail(input.email)) {
    return "Enter a valid email address.";
  }
  const phone = digitsOnly(input.phone);
  if (phone.length < 6 || phone.length > 15) {
    return "Enter a valid phone number.";
  }
  return null;
}

export function buildGuests(
  traveller: TravellerInput,
  rooms: number,
): Guest[] {
  const count = Math.max(1, Math.min(5, rooms));
  return Array.from({ length: count }, (_, i) => ({
    occupancyNumber: i + 1,
    firstName: traveller.firstName.trim(),
    lastName: traveller.lastName.trim(),
    email: traveller.email.trim(),
  }));
}

export type CheckoutDraft = {
  holder: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  guests: Guest[];
  hotelName: string;
};

const DRAFT_PREFIX = "travio.checkout.";

export function checkoutDraftKey(planId: string): string {
  return `${DRAFT_PREFIX}${planId}`;
}

export function saveCheckoutDraft(planId: string, draft: CheckoutDraft): void {
  try {
    sessionStorage.setItem(checkoutDraftKey(planId), JSON.stringify(draft));
  } catch {
    // Private mode can refuse storage; the return screen then asks the user to retry.
  }
}

export function loadCheckoutDraft(planId: string): CheckoutDraft | null {
  try {
    const raw = sessionStorage.getItem(checkoutDraftKey(planId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CheckoutDraft;
    if (!parsed?.holder?.email || !Array.isArray(parsed.guests) || !parsed.guests.length) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function clearCheckoutDraft(planId: string): void {
  try {
    sessionStorage.removeItem(checkoutDraftKey(planId));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export type CheckoutReturn =
  | { kind: "return"; sessionId: string }
  | { kind: "cancel" };

export function checkoutReturn(search: string): CheckoutReturn | null {
  const params = new URLSearchParams(search);
  const state = params.get("checkout");
  if (state === "cancel") return { kind: "cancel" };
  if (state !== "return") return null;
  const sessionId = (params.get("session_id") ?? "").trim();
  if (!sessionId.startsWith("cs_")) return null;
  return { kind: "return", sessionId };
}
