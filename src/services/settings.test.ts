import type { UserSettings } from "../types/settings";
import {
  fiatCurrencies,
  selectableTargetCurrencies,
} from "../data/currencies";
import { defaultSettings, firstRunSettings } from "../utils/defaultSettings";
import { getSettings, normalizeSettings, saveInitialSettings } from "./settings";

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${description}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`
    );
  }
}

function expectDefaults(
  overrides: Partial<UserSettings>,
  description: string
): void {
  expectEqual(
    normalizeSettings(overrides),
    { ...defaultSettings, ...overrides },
    description
  );
}

let stored: Record<string, unknown> = {};
Object.defineProperty(globalThis, "chrome", {
  configurable: true,
  value: {
    storage: {
      sync: {
        get: async () => stored,
        set: async (values: Record<string, unknown>) => {
          stored = values;
        },
      },
    },
  },
});

expectEqual(await getSettings(), defaultSettings, "empty storage defaults");
expectEqual(defaultSettings.unitSystem, "auto", "an update keeps the units of people who never saved settings");

expectEqual(await saveInitialSettings(firstRunSettings), true, "a new install stores its settings");
expectEqual(
  await getSettings(),
  { ...defaultSettings, targetCurrency: "USD", unitSystem: "metric" },
  "a new install starts with US dollars and the metric system"
);
stored = { "euc-settings": { targetCurrency: "EUR" } };
expectEqual(await saveInitialSettings(firstRunSettings), false, "synced settings are kept");
expectEqual((await getSettings()).targetCurrency, "EUR", "synced settings are not overwritten");

expectEqual(
  normalizeSettings({ enabled: false, targetCurrency: "usd" }),
  {
    ...defaultSettings,
    enabled: false,
    targetCurrency: "USD",
  },
  "partial old settings upgrade"
);

expectEqual(
  normalizeSettings({ converterMode: "invalid" }).converterMode,
  defaultSettings.converterMode,
  "invalid converter mode"
);
expectEqual(
  normalizeSettings({ badgeStyle: "invalid" }).badgeStyle,
  defaultSettings.badgeStyle,
  "invalid badge style"
);
expectEqual(
  normalizeSettings({ unitSystem: "invalid" }).unitSystem,
  defaultSettings.unitSystem,
  "invalid unit system"
);
expectEqual(
  normalizeSettings({ targetCurrency: "NOT" }).targetCurrency,
  defaultSettings.targetCurrency,
  "invalid target currency"
);
expectEqual(
  normalizeSettings({
    targetCurrency: "IRR",
    enabled: false,
    whitelist: ["example.com"],
  }),
  {
    ...defaultSettings,
    targetCurrency: "IRT",
    enabled: false,
    whitelist: ["example.com"],
  },
  "persisted IRR target migrates to IRT"
);
expectEqual(
  selectableTargetCurrencies.some((currency) => currency.code === "IRT"),
  true,
  "IRT remains selectable"
);
expectEqual(
  selectableTargetCurrencies.some((currency) => currency.code === "IRR"),
  false,
  "IRR is not selectable"
);
expectEqual(
  selectableTargetCurrencies.some((currency) => currency.code === "USD"),
  true,
  "global targets remain selectable"
);
expectEqual(
  fiatCurrencies.some((currency) => currency.code === "IRR"),
  true,
  "IRR remains canonical parser metadata"
);
expectEqual(
  normalizeSettings({
    whitelist: ["amazon.com", "", 42],
    blacklist: ["example.com", null],
  }),
  {
    ...defaultSettings,
    whitelist: ["amazon.com"],
    blacklist: ["example.com"],
  },
  "invalid domain entries"
);

expectEqual(
  normalizeSettings({
    enabled: "yes",
    badgeVisibility: "sometimes",
    targetLengthUnit: "yards",
    targetWeightUnit: "stone",
    targetTemperatureUnit: "kelvin",
    whitelist: "amazon.com",
    blacklist: 42,
  }),
  defaultSettings,
  "remaining invalid settings reset to defaults"
);

const validSettings: UserSettings = {
  targetCurrency: "USD",
  enabled: false,
  converterMode: "everything",
  badgeStyle: "compact",
  badgeVisibility: "hover",
  unitSystem: "imperial",
  targetLengthUnit: "ft",
  targetWeightUnit: "lb",
  targetTemperatureUnit: "f",
  whitelist: ["amazon.com"],
  blacklist: ["example.com"],
  favoriteCurrencies: ["IRT", "EUR"],
  siteCurrencies: { "shop.ca": "CAD" },
  numberFormat: "short",
};

expectDefaults(validSettings, "valid settings preserved");

expectEqual(
  normalizeSettings({ blacklist: ["https://shop.example.com/products", "www.amazon.com", "not a site"] }).blacklist,
  ["shop.example.com", "www.amazon.com", "not a site"],
  "pasted addresses stored by earlier versions"
);

expectEqual(
  normalizeSettings({ blacklist: ["https://amazon.com/", "amazon.com"] }).blacklist,
  ["amazon.com"],
  "a pasted address and its site count once"
);

expectEqual(
  normalizeSettings({
    favoriteCurrencies: ["EUR", "NOPE", 4, "EUR", "IRT"],
    siteCurrencies: { "shop.ca": "CAD", "shop.test": "NOPE", "other.test": 4 },
    numberFormat: "tiny",
  }),
  { ...defaultSettings, favoriteCurrencies: ["EUR", "IRT"], siteCurrencies: { "shop.ca": "CAD" } },
  "unknown currencies and formats are dropped"
);
