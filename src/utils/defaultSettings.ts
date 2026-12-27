import type { UserSettings } from "../types/settings";

export const defaultSettings: UserSettings = {
  targetCurrency: "USD",
  enabled: true,
  converterMode: "everything",
  badgeStyle: "default",
  badgeVisibility: "always",
  unitSystem: "auto",
  targetLengthUnit: "auto",
  targetWeightUnit: "auto",
  targetTemperatureUnit: "auto",
  whitelist: [],
  blacklist: [],
  favoriteCurrencies: [],
  siteCurrencies: {},
  numberFormat: "exact",
};

/** Stored on a new install. People who never saved their settings keep the defaults above. */
export const firstRunSettings: UserSettings = { ...defaultSettings, unitSystem: "metric" };
