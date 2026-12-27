import { readdirSync, readFileSync } from "node:fs";
import en from "../public/_locales/en/messages.json";
import fa from "../public/_locales/fa/messages.json";
import { t } from "./i18n";

function expect(condition: unknown, description: string): asserts condition {
  if (!condition) throw new Error(description);
}

type Messages = Record<string, { message: string }>;
const placeholders = (text: string): string => [...new Set(text.match(/\$\d/gu))].sort().join();

expect(JSON.stringify(Object.keys(fa)) === JSON.stringify(Object.keys(en)), "both languages have the same texts");
for (const [key, { message }] of Object.entries(en as Messages)) {
  const persian = (fa as Messages)[key].message;
  expect(message.trim() && persian.trim(), `${key} is empty`);
  expect(placeholders(message) === placeholders(persian), `${key} fills in the same values`);
  expect(!/[يىك\u2014]/u.test(message + persian), `${key} uses Persian letters and no long dash`);
}
// The Chrome Web Store refuses longer ones.
for (const { extensionName, extensionDescription } of [en, fa]) {
  expect(extensionName.message.length <= 75 && extensionDescription.message.length <= 132, "store length limits");
}

const sources = readdirSync("src", { recursive: true, encoding: "utf8" })
  .filter((file) => /\.tsx?$/u.test(file) && !file.includes(".test."))
  .map((file) => readFileSync(`src/${file}`, "utf8"))
  .join("") + readFileSync("public/manifest.json", "utf8");
for (const key of Object.keys(en)) {
  expect(new RegExp(`["_]${key}(?:"|__)`, "u").test(sources), `${key} is not used`);
}

expect(t("noRate", "$2") === "No $2 rate is available right now.", "a value is not read as a placeholder");
expect(t("siteCurrencyHint").includes("such as $ or kr."), "a doubled dollar sign is one dollar sign");

Object.defineProperty(globalThis, "chrome", {
  configurable: true,
  value: {
    i18n: {
      // Chrome fills in the values itself; t() asks it to put the placeholders back.
      getMessage: (key: string, values: string[]) =>
        (fa as Messages)[key].message.replace(/\$(\$|\d)/gu, (_match, name: string) =>
          name === "$" ? "$" : values[Number(name) - 1] ?? ""
        ),
    },
  },
});
expect(t("updatedAge", "۵ دقیقه پیش") === "۵ دقیقه پیش به\u200cروز شد", "the browser's language is used");
// The invisible marks keep "http://" from being shown as "//:http" in a Persian sentence.
expect(t("moreSitesNotSaved", "a, b", "۲").includes("\u2068a, b\u2069 و ۲"), "two values keep their order");
