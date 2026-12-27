import type { CurrencyDefinition } from "../data/currencies";
import { t } from "../i18n";

type SearchableCurrency = Pick<CurrencyDefinition, "code" | "name" | "symbols"> & { englishName?: string };

// Most traded first, so "dollar" offers USD before AUD. Only orders equally good matches.
const commonCodes = [
  "USD", "EUR", "JPY", "GBP", "CNY", "AUD", "CAD", "CHF", "HKD", "SGD", "SEK", "KRW", "NOK",
  "NZD", "INR", "MXN", "TWD", "ZAR", "BRL", "DKK", "PLN", "THB", "TRY", "AED", "SAR", "IRT",
];

/** The names in the browser's language. The English ones stay searchable. */
export function localizeCurrencies<T extends SearchableCurrency>(currencies: readonly T[]): T[] {
  const language = t("languageCode");
  if (language === "en") return [...currencies];

  const names = new Intl.DisplayNames(language, { type: "currency", fallback: "none" });
  return currencies.map((currency) => ({
    ...currency,
    name: currency.code === "IRT" ? t("tomanName") : names.of(currency.code) ?? currency.name,
    englishName: currency.name,
  }));
}

/** Lets "zloty", "colon" and "dong" find Złoty, Colón and Đồng, and an Arabic keyboard find Persian names. */
function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\p{M}ʻ'’\u200c]/gu, "")
    .toLowerCase()
    .replace(/đ/gu, "d")
    .replace(/ł/gu, "l")
    .replace(/[يى]/gu, "ی")
    .replace(/ك/gu, "ک");
}

function rank(currency: SearchableCurrency, needle: string): number {
  const code = currency.code.toLowerCase();
  // Persian joins some words with a zero-width character. Many people type a space there, or nothing.
  const name = fold(`${currency.name} ${currency.name.replaceAll("\u200c", " ")} ${currency.englishName ?? ""}`);
  const words = name.split(/[\s-]+/u);
  if (code === needle) return 0;
  if (code.startsWith(needle)) return 1;
  // "us dollar": each typed word starts the code or a word of the name.
  if (needle.split(/\s+/u).every((part) => code.startsWith(part) || words.some((word) => word.startsWith(part)))) return 2;
  if (currency.symbols.some((symbol) => fold(symbol) === needle)) return 3;
  return name.includes(needle) ? 4 : -1;
}

/** Best match first; an empty query keeps the given order. */
export function searchCurrencies<T extends SearchableCurrency>(
  currencies: readonly T[],
  query: string,
  favorites: readonly string[] = []
): readonly T[] {
  const needle = fold(query.trim());
  if (!needle) return currencies;

  const order = [...favorites, ...commonCodes];
  const position = ({ code }: T) => (order.includes(code) ? order.indexOf(code) : order.length);

  return currencies
    .map((currency) => ({ currency, rank: rank(currency, needle) }))
    .filter((match) => match.rank >= 0)
    .sort((left, right) =>
      left.rank - right.rank ||
      position(left.currency) - position(right.currency)
    )
    .map((match) => match.currency);
}

/** The unfiltered list: the current choice, then the favorites or else the usual ones, then the rest in the given order. */
export function groupCurrencies<T extends SearchableCurrency>(
  currencies: readonly T[],
  current: string,
  favorites: readonly string[] = []
): Array<{ label: string; currencies: readonly T[] }> {
  const others = currencies.filter(({ code }) => code !== current);
  const pinned = favorites.length > 0 ? favorites : commonCodes;

  return [
    { label: "", currencies: currencies.filter(({ code }) => code === current) },
    {
      label: t(favorites.length > 0 ? "favorites" : "commonCurrencies"),
      currencies: pinned.flatMap((pinnedCode) => others.filter(({ code }) => code === pinnedCode)),
    },
    { label: t("moreCurrencies"), currencies: others.filter(({ code }) => !pinned.includes(code)) },
  ].filter((group) => group.currencies.length > 0);
}
