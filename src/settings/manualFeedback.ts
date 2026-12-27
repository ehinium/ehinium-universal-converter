import { t } from "../i18n";
import type { CombinedRateStatus } from "../popup/rateStatus";
import type { UserSettings } from "../types/settings";
import { parseCurrencies } from "../utils/currencyParser";
import { parseUnits } from "../utils/unitParser";

export type ManualFeedback = {
  message: string;
  tone: "neutral" | "error";
  invalid: boolean;
};

/** An example that the chosen system converts. */
export function getUnitExample({ unitSystem }: UserSettings): string {
  return unitSystem === "imperial" ? "180 cm" : "5 lb";
}

function looksLikeIncompleteManualInput(value: string): boolean {
  return (
    /^\p{L}{1,5}$/u.test(value) ||
    /^[+-]?[\p{Nd}\s.,٫٬]+°?\p{L}*$/u.test(value)
  );
}

export function getManualFeedback(
  value: string,
  settings: UserSettings,
  status: CombinedRateStatus
): ManualFeedback {
  const input = value.trim();

  if (!input) {
    return {
      message: t("typeAmount"),
      tone: "neutral",
      invalid: false,
    };
  }

  const currencyMatch = parseCurrencies(input)[0];
  const unitMatch = parseUnits(input, { explicit: true })[0];

  if (currencyMatch) {
    if (currencyMatch.currency === settings.targetCurrency) {
      return {
        message: t("alreadyInCurrency", settings.targetCurrency),
        tone: "neutral",
        invalid: false,
      };
    }

    const iranianState = status.iranianBridgeStatus?.state;
    if (iranianState === "unavailable" || iranianState === "misconfigured") {
      return {
        message: t("tomanLoadFailed"),
        tone: "error",
        invalid: false,
      };
    }

    if (status.lastErrorAt !== null) {
      return {
        message: t("ratesLoadFailed"),
        tone: "error",
        invalid: false,
      };
    }

    return {
      message: t("noRate", currencyMatch.currency),
      tone: "neutral",
      invalid: false,
    };
  }

  if (unitMatch) {
    return {
      message: t("alreadyInUnit"),
      tone: "neutral",
      invalid: false,
    };
  }

  if (looksLikeIncompleteManualInput(input)) {
    return {
      message: t("addCurrencyOrUnit", getUnitExample(settings)),
      tone: "neutral",
      invalid: false,
    };
  }

  return {
    message: t("notConvertible", getUnitExample(settings)),
    tone: "error",
    invalid: true,
  };
}
