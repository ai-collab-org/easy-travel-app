export const CURRENCIES = [
  { code: "USD", label: "USD — US dollar" },
  { code: "INR", label: "INR — Indian rupee" },
  { code: "CAD", label: "CAD — Canadian dollar" },
  { code: "AUD", label: "AUD — Australian dollar" },
  { code: "EUR", label: "EUR — Euro" },
] as const;

export type Currency = (typeof CURRENCIES)[number]["code"];

export const CURRENCY_VALUES = CURRENCIES.map((c) => c.code) as [
  Currency,
  ...Currency[],
];

export function isCurrency(value: unknown): value is Currency {
  return typeof value === "string" && CURRENCY_VALUES.includes(value as Currency);
}

const LOCALE: Record<Currency, string> = {
  USD: "en-US",
  INR: "en-IN",
  CAD: "en-US",
  AUD: "en-US",
  EUR: "de-DE",
};

export function formatMoney(
  amount: number,
  currency: Currency,
  decimals = 0,
): string {
  return new Intl.NumberFormat(LOCALE[currency], {
    style: "currency",
    currency,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function amountLabel(
  amount: number,
  currency: Currency,
  decimals = 0,
): string {
  return `${currency} ${amount.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}
