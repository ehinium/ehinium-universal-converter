import { selectableTargetCurrencies } from "../data/currencies";
import { groupCurrencies, localizeCurrencies, searchCurrencies } from "./currencySearch";

const first = (query: string) => searchCurrencies(selectableTargetCurrencies, query)[0]?.code;

for (const [query, expected] of [
  ["usd", "USD"],
  ["us", "USD"],
  ["eur", "EUR"],
  ["euro", "EUR"],
  [" dollar ", "USD"],
  ["us dollar", "USD"],
  ["pound", "GBP"],
  ["canad", "CAD"],
  ["£", "GBP"],
  ["€", "EUR"],
  ["تومان", "IRT"],
  ["dong", "VND"],
  ["zloty", "PLN"],
  ["colon", "CRC"],
  ["paanga", "TOP"],
] as const) {
  if (first(query) !== expected) {
    throw new Error(`"${query}" should offer ${expected} first, got ${first(query)}`);
  }
}

if (searchCurrencies(selectableTargetCurrencies, "zzz").length !== 0) {
  throw new Error("an unknown currency has no matches");
}
if (searchCurrencies(selectableTargetCurrencies, "  ") !== selectableTargetCurrencies) {
  throw new Error("an empty query keeps the full list in order");
}

const groups = groupCurrencies(selectableTargetCurrencies, "PLN");
const grouped = groups.flatMap((group) => group.currencies.map(({ code }) => code));
if (grouped[0] !== "PLN" || groups[1].currencies[0].code !== "USD") {
  throw new Error("the list starts with the current currency, then the common ones");
}
if (new Set(grouped).size !== selectableTargetCurrencies.length || grouped.length !== selectableTargetCurrencies.length) {
  throw new Error("grouping lists every currency exactly once");
}

const starred = groupCurrencies(selectableTargetCurrencies, "PLN", ["TRY", "PLN", "IRT"]);
if (starred[1].label !== "Favorites" || starred[1].currencies.map(({ code }) => code).join() !== "TRY,IRT") {
  throw new Error("favorites replace the common currencies, in the order they were starred");
}
if (new Set(starred.flatMap((group) => group.currencies)).size !== selectableTargetCurrencies.length) {
  throw new Error("favorites leave no currency out");
}
if (searchCurrencies(selectableTargetCurrencies, "dollar", ["CAD"])[0].code !== "CAD") {
  throw new Error("a favorite is the first of equal matches");
}
if (localizeCurrencies(selectableTargetCurrencies)[0].name !== selectableTargetCurrencies[0].name) {
  throw new Error("English keeps the names of the list");
}

const [hongKong] = searchCurrencies(
  [{ code: "HKD", name: "دلار هنگ\u200cکنگ", englishName: "Hong Kong Dollar", symbols: [] }],
  "هنگ کنگ"
);
if (hongKong?.code !== "HKD") throw new Error("a space finds a name written with a zero-width non-joiner");

const persian = [{ code: "USD", name: "دلار آمریکا", englishName: "US Dollar", symbols: ["$"] }];
for (const query of ["دلار", "امريكا", "us dollar"]) {
  if (searchCurrencies(persian, query).length !== 1) throw new Error(`"${query}" should find the dollar`);
}
