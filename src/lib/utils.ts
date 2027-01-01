import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export interface CurrencyRate {
  code: string;
  symbol: string;
  fx_rate_to_usd: number;
  default_tax_pct?: number;
  tax_label?: string;
}

const ZERO_DECIMAL_CURRENCIES = new Set(["JPY", "KRW"]);

export function convertCents(
  amountCents: number,
  fromCurrency: string,
  toCurrency: string,
  rates: CurrencyRate[]
): number {
  if (fromCurrency === toCurrency) return amountCents;
  const from = rates.find((r) => r.code === fromCurrency);
  const to = rates.find((r) => r.code === toCurrency);
  if (!from || !to || from.fx_rate_to_usd === 0) return amountCents;
  const usd = amountCents / from.fx_rate_to_usd;
  return Math.round(usd * to.fx_rate_to_usd);
}

export function formatMoney(
  amountCents: number,
  currency = "USD",
  locale = "en"
): string {
  const isZeroDec = ZERO_DECIMAL_CURRENCIES.has(currency.toUpperCase());
  const value = isZeroDec ? Math.round(amountCents / 100) : amountCents / 100;
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: currency.toUpperCase(),
      maximumFractionDigits: isZeroDec ? 0 : amountCents % 100 === 0 ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(isZeroDec ? 0 : 2)}`;
  }
}

export function formatDateTimeInTz(
  isoUtc: string,
  timeZone = "UTC",
  locale = "en",
  options?: Intl.DateTimeFormatOptions
): string {
  try {
    const date = new Date(isoUtc);
    return new Intl.DateTimeFormat(locale, {
      timeZone,
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      ...options,
    }).format(date);
  } catch {
    return new Date(isoUtc).toISOString().slice(0, 16).replace("T", " ") + " UTC";
  }
}

export function formatRelativeTime(isoUtc: string): string {
  const diffMs = Date.now() - new Date(isoUtc).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(isoUtc).toLocaleDateString();
}

export function normalizeEmailForAbuseCheck(email: string): string {
  const clean = email.trim().toLowerCase();
  const [localPart, domain] = clean.split("@");
  if (!domain) return clean;
  if (domain === "gmail.com" || domain === "googlemail.com") {
    const withoutPlus = localPart.split("+")[0].replace(/\./g, "");
    return `${withoutPlus}@gmail.com`;
  }
  const withoutPlus = localPart.split("+")[0];
  return `${withoutPlus}@${domain}`;
}

export function isValidInternationalPhone(phone: string): boolean {
  return /^\+[1-9]\d{6,14}$/.test(phone.replace(/[\s\-()]/g, ""));
}

export function safeJsonParse<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function getCountryFlagCode(countryCode: string): string {
  if (!countryCode || countryCode.length !== 2) return "GL";
  return countryCode.toUpperCase();
}
