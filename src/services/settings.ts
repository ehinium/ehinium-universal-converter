import type {
  BadgeStyle,
  BadgeVisibility,
  ConverterMode,
  NumberFormat,
  TargetLengthUnit,
  TargetTemperatureUnit,
  TargetWeightUnit,
  UnitSystem,
  UserSettings,
} from "../types/settings";
import { selectableTargetCurrencies } from "../data/currencies";
import { toDomain } from "./domainList";
import { defaultSettings } from "../utils/defaultSettings";

const STORAGE_KEY = "euc-settings";
const supportedCurrencyCodes = new Set(
  selectableTargetCurrencies.map((currency) => currency.code)
);

export function normalizeSettings(value: unknown): UserSettings {
  if (typeof value !== "object" || value === null) {
    return cloneDefaultSettings();
  }

  const stored = value as Record<string, unknown>;

  return {
    targetCurrency: normalizeTargetCurrency(stored.targetCurrency),
    enabled:
      typeof stored.enabled === "boolean"
        ? stored.enabled
        : defaultSettings.enabled,
    converterMode: isConverterMode(stored.converterMode)
      ? stored.converterMode
      : defaultSettings.converterMode,
    badgeStyle: isBadgeStyle(stored.badgeStyle)
      ? stored.badgeStyle
      : defaultSettings.badgeStyle,
    badgeVisibility: isBadgeVisibility(stored.badgeVisibility)
      ? stored.badgeVisibility
      : defaultSettings.badgeVisibility,
    unitSystem: isUnitSystem(stored.unitSystem)
      ? stored.unitSystem
      : defaultSettings.unitSystem,
    targetLengthUnit: isTargetLengthUnit(stored.targetLengthUnit)
      ? stored.targetLengthUnit
      : defaultSettings.targetLengthUnit,
    targetWeightUnit: isTargetWeightUnit(stored.targetWeightUnit)
      ? stored.targetWeightUnit
      : defaultSettings.targetWeightUnit,
    targetTemperatureUnit: isTargetTemperatureUnit(stored.targetTemperatureUnit)
      ? stored.targetTemperatureUnit
      : defaultSettings.targetTemperatureUnit,
    whitelist: normalizeDomainList(stored.whitelist, defaultSettings.whitelist),
    blacklist: normalizeDomainList(stored.blacklist, defaultSettings.blacklist),
    favoriteCurrencies: normalizeFavoriteCurrencies(stored.favoriteCurrencies),
    siteCurrencies: normalizeSiteCurrencies(stored.siteCurrencies),
    numberFormat: isNumberFormat(stored.numberFormat)
      ? stored.numberFormat
      : defaultSettings.numberFormat,
  };
}

function cloneDefaultSettings(): UserSettings {
  return {
    ...defaultSettings,
    whitelist: [...defaultSettings.whitelist],
    blacklist: [...defaultSettings.blacklist],
    favoriteCurrencies: [...defaultSettings.favoriteCurrencies],
    siteCurrencies: { ...defaultSettings.siteCurrencies },
  };
}

function isSupportedCurrency(value: unknown): value is string {
  return typeof value === "string" && supportedCurrencyCodes.has(value);
}

function normalizeFavoriteCurrencies(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter(isSupportedCurrency))] : [];
}

function normalizeSiteCurrencies(value: unknown): Record<string, string> {
  return typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value).filter(([, currency]) => isSupportedCurrency(currency)))
    : {};
}

function normalizeTargetCurrency(value: unknown): string {
  if (typeof value !== "string") {
    return defaultSettings.targetCurrency;
  }

  const normalized = value.trim().toUpperCase();
  if (normalized === "IRR") {
    return "IRT";
  }

  return supportedCurrencyCodes.has(normalized)
    ? normalized
    : defaultSettings.targetCurrency;
}

function isTargetLengthUnit(value: unknown): value is TargetLengthUnit {
  return (
    value === "auto" ||
    value === "mm" ||
    value === "cm" ||
    value === "m" ||
    value === "km" ||
    value === "in" ||
    value === "ft" ||
    value === "yd" ||
    value === "mi"
  );
}

function isUnitSystem(value: unknown): value is UnitSystem {
  return value === "auto" || value === "metric" || value === "imperial";
}

function isTargetWeightUnit(value: unknown): value is TargetWeightUnit {
  return (
    value === "auto" ||
    value === "mg" ||
    value === "g" ||
    value === "kg" ||
    value === "oz" ||
    value === "lb"
  );
}

function isTargetTemperatureUnit(
  value: unknown
): value is TargetTemperatureUnit {
  return value === "auto" || value === "c" || value === "f";
}

function isBadgeStyle(value: unknown): value is BadgeStyle {
  return value === "default" || value === "compact" || value === "minimal";
}

function isBadgeVisibility(value: unknown): value is BadgeVisibility {
  return value === "always" || value === "hover";
}

function isConverterMode(value: unknown): value is ConverterMode {
  return value === "currencies" || value === "units" || value === "everything";
}

function isNumberFormat(value: unknown): value is NumberFormat {
  return value === "exact" || value === "whole" || value === "short";
}

function normalizeDomainList(
  value: unknown,
  fallback: readonly string[]
): string[] {
  if (!Array.isArray(value)) {
    return [...fallback];
  }

  const domains = value
    .filter(
      (item): item is string =>
        typeof item === "string" && item.trim().length > 0
    )
    // Earlier versions stored pasted addresses as typed, and those never matched a site.
    .map((item) => toDomain(item) ?? item);

  return [...new Set(domains)];
}

export async function getSettings(): Promise<UserSettings> {
  const result = await chrome.storage.sync.get(STORAGE_KEY);

  return normalizeSettings(result[STORAGE_KEY]);
}

export async function saveSettings(
  settings: UserSettings
): Promise<void> {
  await chrome.storage.sync.set({
    [STORAGE_KEY]: settings,
  });
}

/** False when settings are already there: synced from another computer, or left from an earlier install. */
export async function saveInitialSettings(settings: UserSettings): Promise<boolean> {
  const result = await chrome.storage.sync.get(STORAGE_KEY);
  if (result[STORAGE_KEY] !== undefined) return false;

  await saveSettings(settings);
  return true;
}

export function subscribeToSettingsChanges(
  callback: (settings: UserSettings) => void
): () => void {
  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string
  ): void => {
    const settingsChange = changes[STORAGE_KEY];

    if (areaName === "sync" && settingsChange) {
      callback(normalizeSettings(settingsChange.newValue));
    }
  };

  chrome.storage.onChanged.addListener(listener);

  return () => {
    chrome.storage.onChanged.removeListener(listener);
  };
}
