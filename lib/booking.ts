export type CardInput = {
  number: string;
  cvc: string;
  expiryMonth: string;
  expiryYear: string;
};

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

export function splitExpiry(value: string): { month: string; year: string } {
  const digits = digitsOnly(value);
  if (digits.length === 3) {
    return { month: `0${digits.slice(0, 1)}`, year: `20${digits.slice(1)}` };
  }
  if (digits.length === 4) {
    return { month: digits.slice(0, 2), year: `20${digits.slice(2)}` };
  }
  if (digits.length === 5) {
    return { month: `0${digits.slice(0, 1)}`, year: digits.slice(1) };
  }
  if (digits.length === 6) {
    return { month: digits.slice(0, 2), year: digits.slice(2) };
  }
  return { month: "", year: "" };
}

export function validateCard(input: CardInput, now = new Date()): string | null {
  const number = digitsOnly(input.number);
  if (number.length < 13 || number.length > 19) {
    return "Enter a valid card number.";
  }
  if (!/^\d{3,4}$/.test(input.cvc.trim())) {
    return "Enter the 3 or 4 digit security code.";
  }
  const month = Number(input.expiryMonth);
  const year = Number(input.expiryYear);
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    return "Enter a valid expiry month.";
  }
  if (!Number.isInteger(year) || String(input.expiryYear).length !== 4) {
    return "Enter a valid expiry year.";
  }
  const nowYear = now.getUTCFullYear();
  const nowMonth = now.getUTCMonth() + 1;
  if (year < nowYear || (year === nowYear && month < nowMonth)) {
    return "That card has expired.";
  }
  return null;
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
