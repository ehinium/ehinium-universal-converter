import { t } from "../i18n";
import type { ExchangeRateStatus } from "../services/rates";
import type { RateProviderName } from "../types/rates";
import type { IranianBridgeClientResult } from "../services/iranianBridgeClient";

export type IranianBridgeStatus = {
  state:
    | "not-required"
    | "loading"
    | "fresh"
    | "stale"
    | "unavailable"
    | "misconfigured";
  updatedAt?: string;
  sourceUpdatedAt?: string | null;
  cacheSource?: "memory" | "storage" | "network";
  refreshError?: string;
};

export type CombinedRateStatus = ExchangeRateStatus & {
  iranianBridgeStatus?: IranianBridgeStatus;
};

export const notRequiredIranianBridgeStatus: IranianBridgeStatus = {
  state: "not-required",
};

const providerLabels: Record<RateProviderName, string> = {
  frankfurter: "Frankfurter",
  fawaz: "Fawaz",
  "frankfurter+fawaz": "Frankfurter + Fawaz",
};

function formatAge(fetchedAt: number, now: number): string {
  const elapsedMinutes = Math.max(0, Math.floor((now - fetchedAt) / 60000));
  if (elapsedMinutes < 1) return t("justNow");

  const elapsedHours = Math.floor(elapsedMinutes / 60);
  const format = new Intl.RelativeTimeFormat(t("languageCode"));
  if (elapsedMinutes < 60) return format.format(-elapsedMinutes, "minute");
  if (elapsedHours < 48) return format.format(-elapsedHours, "hour");
  return format.format(-Math.floor(elapsedHours / 24), "day");
}

export function getIranianBridgeStatus(
  result: IranianBridgeClientResult
): IranianBridgeStatus {
  return {
    state: result.freshness,
    updatedAt: result.rate.updatedAt,
    sourceUpdatedAt: result.rate.sourceUpdatedAt,
    cacheSource: result.source,
    ...(result.refreshError === undefined
      ? {}
      : { refreshError: result.refreshError }),
  };
}

/** Two lines: how old the rate is, then where it comes from. */
export function formatIranianBridgeStatus(
  status: IranianBridgeStatus,
  now = Date.now()
): string[] {
  if (status.state === "not-required") return [];
  if (status.state === "loading") return [t("loadingTomanRate")];
  if (status.state === "unavailable" || status.state === "misconfigured") return [t("tomanUnavailable")];

  const updatedTime = Date.parse(status.updatedAt ?? "");
  return [
    Number.isFinite(updatedTime) ? t("updatedAge", formatAge(updatedTime, now)) : t("updatedTimeUnknown"),
    t(status.state === "stale" ? "cachedRateSource" : "rateSource", "ehinium"),
  ];
}

export function formatRateStatus(
  status: ExchangeRateStatus,
  now = Date.now()
): string[] {
  if (status.lastErrorAt !== null) {
    return [
      t("ratesFailed"),
      t(status.response ? "usingCachedRates" : "tryRefreshing"),
    ];
  }

  if (!status.response) {
    return [t("notLoadedYet")];
  }

  return [
    status.fetchedAt !== null
      ? t("updatedAge", formatAge(status.fetchedAt, now))
      : t("ratesDated", status.response.date),
    t("rateSource", providerLabels[status.response.provider]),
  ];
}

export type RateNotice = {
  text: string;
  failed: boolean;
};

/** The one line the popup needs: how old the rates are, or what went wrong. */
export function getRateNotice(
  status: CombinedRateStatus,
  now = Date.now()
): RateNotice | null {
  const iranianRate = status.iranianBridgeStatus ?? notRequiredIranianBridgeStatus;

  if (status.lastErrorAt !== null) {
    return {
      text: t(status.response ? "refreshFailedSavedRates" : "ratesNotLoaded"),
      failed: true,
    };
  }

  if (iranianRate.state === "unavailable" || iranianRate.state === "misconfigured") {
    return { text: t("tomanUnavailableNow"), failed: true };
  }

  if (iranianRate.state === "loading") return { text: t("loadingTomanRate"), failed: false };

  const iranianUpdatedAt = Date.parse(iranianRate.updatedAt ?? "");
  if (Number.isFinite(iranianUpdatedAt)) {
    return iranianRate.refreshError
      ? { text: t("tomanRefreshFailed"), failed: true }
      : { text: t("tomanUpdatedAge", formatAge(iranianUpdatedAt, now)), failed: false };
  }

  return status.response && status.fetchedAt !== null
    ? { text: t("ratesUpdatedAge", formatAge(status.fetchedAt, now)), failed: false }
    : null;
}

export async function refreshRateStatus(
  baseCurrency: string,
  fetcher: (baseCurrency: string) => Promise<unknown>
): Promise<void> {
  await fetcher(baseCurrency);
}
