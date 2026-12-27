import { parseCurrencies } from "./currencyParser";
import {
  keepSignsInPlace,
  formatBadgeCurrency,
  formatConvertedCurrency,
  formatConvertedUnit,
} from "./displayFormatting";

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (actual !== expected) {
    throw new Error(
      `${description}: expected ${String(expected)}, received ${String(actual)}`
    );
  }
}

for (const [amount, expected] of [
  [2372.3, "$2,372.30"],
  [7.29, "$7.29"],
  [0.2456, "$0.2456"],
  [0.004812, "$0.004812"],
  [1234567.8, "$1,234,567.80"],
] as const) {
  expectEqual(
    formatConvertedCurrency(amount, "USD"),
    expected,
    `converted currency ${amount}`
  );
}

for (const [amount, currency, expected, description] of [
  [20000000, "IRT", "20,000,000 IRT", "grouped IRT output"],
  [1234.75, "IRT", "1,235 IRT", "zero-decimal IRT output"],
  [200000000, "IRR", "20,000,000 IRT", "IRR output normalization"],
] as const) {
  expectEqual(
    formatConvertedCurrency(amount, currency),
    expected,
    description
  );
}

for (const [amount, unit, expected] of [
  [25.4, "cm", "25.4 cm"],
  [1.52, "m", "1.52 m"],
  [81.65, "kg", "81.65 kg"],
  [0.0045, "km", "0.0045 km"],
  [10000, "kg", "10,000 kg"],
] as const) {
  expectEqual(
    formatConvertedUnit(amount, unit),
    expected,
    `converted unit ${amount}`
  );
}

for (const [amount, currency, format, expected] of [
  [1336.26, "USD", "exact", "$1,336.26"],
  [1336.26, "USD", "whole", "$1,336"],
  [1336.26, "USD", "short", "$1,336"],
  [9999.6, "USD", "short", "$10,000"],
  [12345.67, "USD", "short", "$12.3K"],
  [12500000, "IRT", "short", "12.5M IRT"],
  [12500000, "IRT", "whole", "12,500,000 IRT"],
  [0.4, "USD", "whole", "$0.4"],
  [0.4, "USD", "short", "$0.4"],
  [-1336.26, "USD", "whole", "-$1,336"],
] as const) {
  expectEqual(formatBadgeCurrency(amount, currency, format), expected, `${format} badge ${amount} ${currency}`);
}

// Each language needs its own copy of the module, which reads the browser language once.
for (const [language, expected] of [
  ["de", "1.336,26 $"],
  ["fr", "1 336,26 $US"],
  ["fa", "$ 1,336.26"],
  ["en-US@posix", "$1,336.26"],
  ["zh-TW", "US$1,336.26"],
] as const) {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { i18n: { getUILanguage: () => language, getMessage: () => "" } },
  });
  const path = `./displayFormatting?language=${language}`;
  const localized = (await import(path)) as typeof import("./displayFormatting");
  expectEqual(
    localized.formatConvertedCurrency(1336.26, "USD").replace(/\s/gu, " "),
    expected,
    `${language} currency`
  );
  if (language === "de") {
    const short = (amount: number) => localized.formatBadgeCurrency(amount, "USD", "short").replace(/\s/gu, " ");
    expectEqual(short(12345.67), "12.346 $", "German has no short form for thousands, so nothing more is rounded away");
    expectEqual(short(1234567), "1,23 Mio. $", "German millions are short");
  }
}

// The sign of the local currency must not turn into the "$" of the prices next to it.
for (const [language, currency, expected] of [
  ["zh-TW", "TWD", "NT$20.00"],
  ["zh-CN", "CNY", "CN¥20.00"],
  ["en-CA", "CAD", "CA$20.00"],
  ["en-AU", "AUD", "A$20.00"],
  ["en-US", "TWD", "NT$20.00"],
  // These name the country after the sign. EUC does not read them back, with or without this rule.
  ["fr", "CAD", "20,00 $CA"],
  ["fr-CA", "AUD", "20,00 $ AU"],
  ["fa", "CNY", "¥CN 20.00"],
] as const) {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { i18n: { getUILanguage: () => language, getMessage: () => "" } },
  });
  const path = `./displayFormatting?sign=${language}`;
  const localized = (await import(path)) as typeof import("./displayFormatting");
  const text = localized.formatConvertedCurrency(20, currency).replace(/\s/gu, " ");
  expectEqual(text, expected, `${language} ${currency}`);
  if (!/^f/u.test(language)) expectEqual(parseCurrencies(text)[0]?.currency, currency, `${text} is read back as ${currency}`);
}

for (const [text, expected] of [
  ["−633,399 تومان", "\u2066−633,399\u2069 تومان"],
  ["-20.00 د.إ.", "\u2066-20.00\u2069 د.إ."],
  ["12 ألف US$", "12 ألف US$\u200e"],
  ["633,399 تومان", "633,399 تومان"],
  ["-$1,336.26", "-$1,336.26"],
] as const) {
  expectEqual(keepSignsInPlace(text), expected, `signs of ${text}`);
}
