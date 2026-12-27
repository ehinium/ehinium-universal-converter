import { browserLanguage, t } from "../i18n";
import type { NumberFormat } from "../types/settings";
import type { UnitCode } from "./unitTypes";

const readableNumberOptions: Intl.NumberFormatOptions = { maximumFractionDigits: 6 };
const wholeNumber: Intl.NumberFormatOptions = { minimumFractionDigits: 0, maximumFractionDigits: 0 };
// "$1,336" is already short, and "$1.34K" would hide more than it saves.
const SHORT_FROM = 10_000;
const numberFormatters = new Map<string, Intl.NumberFormat>();
const DIRECTION_MARKS = /[\u200e\u200f\u061c]/gu;
let displayLanguage: string | undefined;

// Building an Intl.NumberFormat costs far more than formatting with one, and a
// page formats hundreds of badges with a handful of option sets. The first one
// also loads the locale data, so none is built before a page has something to show.
function formatNumber(amount: number, options: Intl.NumberFormatOptions): string {
  const key = JSON.stringify(options);
  let formatter = numberFormatters.get(key);
  if (!formatter) {
    displayLanguage ??= browserLanguage();
    // Latin digits in every language, so a copied price still works in a spreadsheet.
    formatter = new Intl.NumberFormat(displayLanguage, { numberingSystem: "latn", ...options });
    numberFormatters.set(key, formatter);
  }
  // Invisible marks of right-to-left languages. They would end up in the copied text.
  return formatter.format(amount).replace(DIRECTION_MARKS, "");
}

function getCurrencyFractionDigits(amount: number): {
  minimumFractionDigits: number;
  maximumFractionDigits: number;
} {
  const absoluteAmount = Math.abs(amount);

  if (absoluteAmount >= 1) {
    return {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    };
  }

  if (absoluteAmount >= 0.01) {
    return {
      minimumFractionDigits: 0,
      maximumFractionDigits: 4,
    };
  }

  return {
    minimumFractionDigits: 0,
    maximumFractionDigits: 6,
  };
}

function getUnitMaximumFractionDigits(amount: number): number {
  return Math.abs(amount) > 0 && Math.abs(amount) < 0.01 ? 4 : 2;
}

export function formatReadableNumber(amount: number): string {
  return formatNumber(amount, readableNumberOptions);
}

const unitLabels: Partial<Record<UnitCode, string>> = {
  c: "°C",
  f: "°F",
  floz: "fl oz",
  l: "L",
};

export function formatUnitLabel(unit: UnitCode): string {
  return unitLabels[unit] ?? unit;
}

/** How several amounts of one unit are joined: dimensions `60 × 84`, ranges `30–49`. */
export type UnitAmountJoiner = "dimension" | "range";

function joinAmounts(amounts: readonly string[], joiner: UnitAmountJoiner): string {
  return amounts.join(joiner === "range" ? "–" : " × ");
}

export function formatSourceCurrency(amount: number, currency: string): string {
  return `${formatReadableNumber(amount)} ${currency.toUpperCase()}`;
}

/** Accepts one amount or the amounts of a dimension such as `60 × 84`. */
export function formatSourceUnit(
  amount: number | readonly number[],
  unit: UnitCode,
  joiner: UnitAmountJoiner = "dimension"
): string {
  const amounts = typeof amount === "number" ? [amount] : amount;
  return `${joinAmounts(amounts.map(formatReadableNumber), joiner)} ${formatUnitLabel(unit)}`;
}

// Some browser languages shorten the sign of their own currency to "$" or "¥". Next to US prices that
// misleads, and EUC would read a copied "$3,306.88" as US dollars. French and Persian name the country
// after the sign, as in "$CA", which is clear already.
const fullSigns: Record<string, string> = {
  AUD: "A$", CAD: "CA$", CNY: "CN¥", MXN: "MX$", NZD: "NZ$", SGD: "S$", TWD: "NT$",
};

function formatCurrency(
  amount: number,
  currency: string,
  digits: Intl.NumberFormatOptions
): string {
  if (currency === "IRT") return t("tomanAmount", formatNumber(amount, digits));

  try {
    const text = formatNumber(amount, { style: "currency", currency, ...digits });
    return currency in fullSigns ? text.replace(/(?<!\p{L})[$¥](?!\s?\p{L})/u, () => fullSigns[currency]) : text;
  } catch {
    return `${currency} ${formatNumber(amount, digits)}`;
  }
}

export function formatConvertedCurrency(
  amount: number,
  currency: string
): string {
  const normalizedCurrency = currency.toUpperCase();

  if (normalizedCurrency === "IRR") return formatCurrency(amount / 10, "IRT", wholeNumber);
  return formatCurrency(
    amount,
    normalizedCurrency,
    normalizedCurrency === "IRT" ? wholeNumber : getCurrencyFractionDigits(amount)
  );
}

/**
 * For text on screen, not for copied text: next to Persian or Arabic words the minus of "−5,000" would
 * move to the end of the number and "US$" would read "$US".
 */
export function keepSignsInPlace(text: string): string {
  if (!/\p{Script=Arabic}/u.test(text)) return text;
  return text.replace(/^[-−].*\d/u, "\u2066$&\u2069").replace(/(?<=\p{L})\p{Sc}$/u, "$&\u200e");
}

/** The price as a badge shows it. Its tooltip and the copied text use the exact amount. */
export function formatBadgeCurrency(
  amount: number,
  currency: string,
  format: NumberFormat = "exact"
): string {
  const size = Math.abs(amount);
  // Rounding $0.40 would show a price of $0.
  if (format === "exact" || size < 1) return keepSignsInPlace(formatConvertedCurrency(amount, currency));

  return keepSignsInPlace(formatCurrency(
    amount,
    currency,
    format === "short" && size >= SHORT_FROM
      // Whole numbers where a language has no short form: "12.300 $" for 12345.67 would look exact in German.
      ? { notation: "compact", maximumSignificantDigits: 3, maximumFractionDigits: 0, roundingPriority: "morePrecision" }
      : wholeNumber
  ));
}

/** Accepts one amount or the amounts of a dimension such as `152.4 × 213.36`. */
export function formatConvertedUnit(
  amount: number | readonly number[],
  unit: UnitCode,
  joiner: UnitAmountJoiner = "dimension"
): string {
  const amounts = typeof amount === "number" ? [amount] : amount;
  const formattedAmounts = amounts.map((value) =>
    formatNumber(value, { maximumFractionDigits: getUnitMaximumFractionDigits(value) })
  );

  return `${joinAmounts(formattedAmounts, joiner)} ${formatUnitLabel(unit)}`;
}
