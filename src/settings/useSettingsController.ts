import { useCallback, useEffect, useRef, useState } from "react";
import { selectableTargetCurrencies } from "../data/currencies";
import { t } from "../i18n";
import { getSiteCurrency, isDomainAllowed } from "../services/domainRules";
import {
  getExchangeRates,
  getCachedExchangeRateStatus,
  getExchangeRateStatus,
  refreshExchangeRates,
  type ExchangeRateStatus,
} from "../services/rates";
import {
  getManualConversion,
  type ManualConversionResult,
} from "../services/selectedTextConverter";
import {
  IranianBridgeClientError,
  requestIranianBridgeRateDetails,
} from "../services/iranianBridgeClient";
import {
  getSettings,
  saveSettings,
  subscribeToSettingsChanges,
} from "../services/settings";
import { notifyActiveTabSettingsChanged } from "../services/settingsApply";
import {
  activeTabNeedsReload,
  getActiveTabHostname,
  reloadActiveTab,
  setSiteAllowed,
  setSiteCurrency,
} from "../services/siteControls";
import type { UserSettings } from "../types/settings";
import { parseCurrencies, setActiveCurrencyContext } from "../utils/currencyParser";
import {
  copyManualConversion,
  formatManualConversionInput,
} from "../popup/manualConversion";
import {
  getIranianBridgeStatus,
  notRequiredIranianBridgeStatus,
  refreshRateStatus,
  type CombinedRateStatus,
  type IranianBridgeStatus,
} from "../popup/rateStatus";
import { mergeDraft, parseDomainList } from "../services/domainList";
import { localizeCurrencies } from "./currencySearch";
import { getManualFeedback, type ManualFeedback } from "./manualFeedback";

const MANUAL_CONVERSION_DEBOUNCE_MS = 250;
const COPY_FEEDBACK_DURATION_MS = 900;

export type SettingsSurface = "popup" | "options";

export type SettingsControllerDependencies = {
  getSettings: typeof getSettings;
  saveSettings: typeof saveSettings;
  subscribeToSettingsChanges: typeof subscribeToSettingsChanges;
  notifyActiveTabSettingsChanged: typeof notifyActiveTabSettingsChanged;
  getActiveTabHostname: typeof getActiveTabHostname;
  activeTabNeedsReload: typeof activeTabNeedsReload;
  reloadActiveTab: typeof reloadActiveTab;
  setSiteAllowed: typeof setSiteAllowed;
  isDomainAllowed: typeof isDomainAllowed;
  getExchangeRates: typeof getExchangeRates;
  getCachedExchangeRateStatus: typeof getCachedExchangeRateStatus;
  getExchangeRateStatus: typeof getExchangeRateStatus;
  refreshExchangeRates: typeof refreshExchangeRates;
  refreshRateStatus: typeof refreshRateStatus;
  requestIranianBridgeRateDetails: typeof requestIranianBridgeRateDetails;
  getManualConversion: typeof getManualConversion;
  copyManualConversion: typeof copyManualConversion;
  formatManualConversionInput: typeof formatManualConversionInput;
  openOptionsPage: () => Promise<void>;
};

const defaultDependencies: SettingsControllerDependencies = {
  getSettings,
  saveSettings,
  subscribeToSettingsChanges,
  notifyActiveTabSettingsChanged,
  getActiveTabHostname,
  activeTabNeedsReload,
  reloadActiveTab,
  setSiteAllowed,
  isDomainAllowed,
  getExchangeRates,
  getCachedExchangeRateStatus,
  getExchangeRateStatus,
  refreshExchangeRates,
  refreshRateStatus,
  requestIranianBridgeRateDetails,
  getManualConversion,
  copyManualConversion,
  formatManualConversionInput,
  openOptionsPage: () => chrome.runtime.openOptionsPage(),
};

const sortedCurrencies = localizeCurrencies(selectableTargetCurrencies).sort((left, right) =>
  left.code.localeCompare(right.code)
);

function getGlobalStatusBase(targetCurrency: string): string {
  return targetCurrency === "IRT" ? "USD" : targetCurrency;
}

function iranianStatusIsRequired(
  targetCurrency: string | undefined,
  manualInput: string
): boolean {
  if (targetCurrency === "IRT") return true;
  const source = parseCurrencies(manualInput)[0]?.currency;
  return source === "IRT" || source === "IRR";
}

function getIranianStatusError(error: unknown): IranianBridgeStatus {
  return {
    state:
      error instanceof IranianBridgeClientError &&
      error.code === "misconfigured"
        ? "misconfigured"
        : "unavailable",
  };
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : t("somethingWrong");
}

function getSaveErrorMessage(error: unknown): string {
  return t(/quota/iu.test(getErrorMessage(error)) ? "saveFailedQuota" : "saveFailed");
}

export type SettingsController = {
  settings: UserSettings | null;
  currencies: typeof sortedCurrencies;
  whitelistDraft: string;
  blacklistDraft: string;
  error: string | null;
  isLoading: boolean;
  isSaving: boolean;
  currentHostname: string | null;
  currentSiteIsAllowed: boolean;
  manualInput: string;
  manualResult: ManualConversionResult | null;
  manualFeedback: ManualFeedback | null;
  isManualConverting: boolean;
  copyLabel: string;
  manualInputRef: React.RefObject<HTMLInputElement | null>;
  rateStatus: CombinedRateStatus;
  isRefreshingRates: boolean;
  pageNeedsReload: boolean;
  updateSetting: <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K]
  ) => void;
  updateTargetCurrency: (targetCurrency: string) => void;
  updateDomainDraft: (key: "whitelist" | "blacklist", value: string) => void;
  saveDomains: (key: "whitelist" | "blacklist") => void;
  setCurrentSiteEnabled: (enabled: boolean) => void;
  updateSiteCurrency: (currency: string | null) => void;
  toggleFavorite: (currency: string) => void;
  updateManualInput: (value: string) => void;
  formatManualInput: (value: string) => void;
  formatPastedManualInput: () => void;
  copyManualResult: () => void;
  refreshRates: () => void;
  reloadPage: () => void;
  openOptionsPage: () => void;
};

export function useSettingsController(
  surface: SettingsSurface,
  dependencies: SettingsControllerDependencies = defaultDependencies
): SettingsController {
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [whitelistDraft, setWhitelistDraft] = useState("");
  const [blacklistDraft, setBlacklistDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [currentHostname, setCurrentHostname] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState("");
  const [manualResult, setManualResult] =
    useState<ManualConversionResult | null>(null);
  const [isManualConverting, setIsManualConverting] = useState(false);
  const [copyLabel, setCopyLabel] = useState(() => t("copy"));
  const [rateStatus, setRateStatus] = useState<ExchangeRateStatus>({
    response: null,
    fetchedAt: null,
    lastErrorAt: null,
  });
  const [iranianBridgeStatus, setIranianBridgeStatus] =
    useState<IranianBridgeStatus>(notRequiredIranianBridgeStatus);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [rateRefreshCount, setRateRefreshCount] = useState(0);
  const [pageNeedsReload, setPageNeedsReload] = useState(false);
  const settingsRef = useRef<UserSettings | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  // The value before it was tidied: "$20" is another amount once the site has another currency.
  const typedInputRef = useRef("");
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveVersionRef = useRef(0);
  const savesPendingRef = useRef(0);
  const rateRefreshIdRef = useRef(0);
  const iranianStatusRequestIdRef = useRef(0);
  const mountedRef = useRef(true);

  const showSettings = useCallback((nextSettings: UserSettings): void => {
    const shownSettings = settingsRef.current;
    if (JSON.stringify(nextSettings) === JSON.stringify(shownSettings)) return;

    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    for (const [key, setDraft] of [["whitelist", setWhitelistDraft], ["blacklist", setBlacklistDraft]] as const) {
      const next = nextSettings[key];
      if (!shownSettings) setDraft(next.join("\n"));
      else if (next.join() !== shownSettings[key].join()) {
        setDraft((draft) => mergeDraft(draft, shownSettings[key], next));
      }
    }
  }, []);

  const loadRateStatus = useCallback(async (targetCurrency: string): Promise<void> => {
    const statusBase = getGlobalStatusBase(targetCurrency);
    const requestId = rateRefreshIdRef.current + 1;
    rateRefreshIdRef.current = requestId;
    const status = await dependencies
      .getCachedExchangeRateStatus(statusBase)
      .catch(() => dependencies.getExchangeRateStatus(statusBase));
    if (mountedRef.current && rateRefreshIdRef.current === requestId) {
      setIsRefreshingRates(false);
      setRateStatus(status);
    }
  }, [dependencies]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const hostnameRequest =
      surface === "popup"
        ? dependencies.getActiveTabHostname()
        : Promise.resolve(null);

    void Promise.all([dependencies.getSettings(), hostnameRequest])
      .then(async ([loadedSettings, hostname]) => {
        if (cancelled) return;

        showSettings(loadedSettings);
        setCurrentHostname(hostname);

        await loadRateStatus(loadedSettings.targetCurrency);
      })
      .catch((loadError: unknown) => {
        if (!cancelled) {
          setError(getErrorMessage(loadError));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dependencies, surface, showSettings, loadRateStatus]);

  // The popup, the settings page and other synced browsers can all change the same settings.
  useEffect(
    () =>
      dependencies.subscribeToSettingsChanges((changedSettings) => {
        const shownSettings = settingsRef.current;
        if (savesPendingRef.current > 0 || !shownSettings) return;

        showSettings(changedSettings);
        if (changedSettings.targetCurrency !== shownSettings.targetCurrency) {
          void loadRateStatus(changedSettings.targetCurrency);
        }
      }),
    [dependencies, showSettings, loadRateStatus]
  );

  // A shop page loads the rates of a new currency only after the change, while this page is in the background.
  useEffect(() => {
    const update = () => {
      const shownSettings = settingsRef.current;
      if (shownSettings && !isRefreshingRates) void loadRateStatus(shownSettings.targetCurrency);
    };
    window.addEventListener("focus", update);
    return () => window.removeEventListener("focus", update);
  }, [loadRateStatus, isRefreshingRates]);

  useEffect(() => {
    if (surface !== "popup") return;
    let cancelled = false;
    void dependencies
      .activeTabNeedsReload()
      .catch(() => false)
      .then((needsReload) => {
        if (!cancelled) setPageNeedsReload(needsReload);
      });

    return () => {
      cancelled = true;
    };
  }, [dependencies, surface]);

  const iranianRateRequired = iranianStatusIsRequired(
    settings?.targetCurrency,
    manualInput
  );

  useEffect(() => {
    const requestId = iranianStatusRequestIdRef.current + 1;
    iranianStatusRequestIdRef.current = requestId;

    if (!iranianRateRequired) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset status when the external rate subscription is no longer required.
      setIranianBridgeStatus(notRequiredIranianBridgeStatus);
      return;
    }

    let cancelled = false;
    setIranianBridgeStatus({ state: "loading" });
    void dependencies
      .requestIranianBridgeRateDetails()
      .then((result) => {
        if (!cancelled && iranianStatusRequestIdRef.current === requestId) {
          setIranianBridgeStatus(getIranianBridgeStatus(result));
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled && iranianStatusRequestIdRef.current === requestId) {
          setIranianBridgeStatus(getIranianStatusError(requestError));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [dependencies, iranianRateRequired]);

  // A price pasted from this site is in the currency chosen for it. Before the conversion below, which reads it.
  useEffect(() => {
    const siteCurrency = getSiteCurrency(currentHostname ?? "", settings?.siteCurrencies ?? {});
    setActiveCurrencyContext(siteCurrency ? { currency: siteCurrency, source: "user" } : null);
  }, [currentHostname, settings]);

  useEffect(() => {
    let cancelled = false;
    const value = manualInput.trim();

    if (!settings || !value) {
      return;
    }

    const timer = setTimeout(() => {
      setIsManualConverting(true);
      void dependencies
        // A typed value is converted even where pages are left alone.
        .getManualConversion(value, { ...settings, enabled: true, converterMode: "everything" }, {
          async getRates(baseCurrency) {
            try {
              return (
                await dependencies.getExchangeRates(baseCurrency)
              ).rates;
            } finally {
              if (!cancelled) {
                setRateStatus(
                  dependencies.getExchangeRateStatus(baseCurrency)
                );
              }
            }
          },
          async getGlobalRates(baseCurrency) {
            try {
              return await dependencies.getExchangeRates(baseCurrency);
            } finally {
              if (!cancelled) {
                setRateStatus(
                  dependencies.getExchangeRateStatus(baseCurrency)
                );
              }
            }
          },
        })
        .then((result) => {
          if (!cancelled) {
            setManualResult(result);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setManualResult(null);
          }
        })
        .finally(() => {
          if (!cancelled) {
            setIsManualConverting(false);
          }
        });
    }, MANUAL_CONVERSION_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [dependencies, manualInput, settings, rateRefreshCount]);

  function updateSettings(nextSettings: UserSettings): void {
    const saveVersion = saveVersionRef.current + 1;
    saveVersionRef.current = saveVersion;
    settingsRef.current = nextSettings;
    setSettings(nextSettings);
    setError(null);
    setIsSaving(true);
    savesPendingRef.current += 1;

    const saveOperation = saveQueueRef.current
      .catch(() => undefined)
      .then(() => dependencies.saveSettings(nextSettings));

    saveQueueRef.current = saveOperation;

    void saveOperation
      .then(() => {
        // Not awaited: a busy page answers late, and the change is already saved.
        if (surface === "popup") void updatePageAfterSave(saveVersion);
      })
      .catch(async (saveError: unknown) => {
        const storedSettings = await dependencies.getSettings().catch(() => null);
        if (
          mountedRef.current &&
          saveVersionRef.current === saveVersion
        ) {
          setError(getSaveErrorMessage(saveError));
          // Show what is really stored. The website drafts keep the text that was not saved.
          if (storedSettings) {
            settingsRef.current = storedSettings;
            setSettings(storedSettings);
            if (storedSettings.targetCurrency !== nextSettings.targetCurrency) {
              void loadRateStatus(storedSettings.targetCurrency);
            }
          }
        }
      })
      .finally(() => {
        savesPendingRef.current -= 1;
        if (
          mountedRef.current &&
          saveVersionRef.current === saveVersion
        ) {
          setIsSaving(false);
        }
      });
  }

  async function updatePageAfterSave(saveVersion: number): Promise<void> {
    const needsReload =
      !(await dependencies.notifyActiveTabSettingsChanged()) &&
      (await dependencies.activeTabNeedsReload().catch(() => false));
    if (mountedRef.current && saveVersionRef.current === saveVersion) {
      setPageNeedsReload(needsReload);
    }
  }

  function updateSetting<K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K]
  ): void {
    const currentSettings = settingsRef.current;
    if (currentSettings) {
      updateSettings({ ...currentSettings, [key]: value });
    }
  }

  function updateTargetCurrency(targetCurrency: string): void {
    const currentSettings = settingsRef.current;
    if (!currentSettings) {
      return;
    }

    setIsRefreshingRates(false);
    setRateStatus(dependencies.getExchangeRateStatus(getGlobalStatusBase(targetCurrency)));
    updateSettings({ ...currentSettings, targetCurrency });
    // The amount on screen is in the old currency.
    setManualResult(null);
    setIsManualConverting(Boolean(manualInput.trim()));
    void loadRateStatus(targetCurrency);
  }

  function updateDomainDraft(key: "whitelist" | "blacklist", value: string): void {
    setError(null);
    (key === "whitelist" ? setWhitelistDraft : setBlacklistDraft)(value);
  }

  function saveDomains(key: "whitelist" | "blacklist"): void {
    const currentSettings = settingsRef.current;
    if (!currentSettings) return;

    const draft = key === "whitelist" ? whitelistDraft : blacklistDraft;
    const { domains, invalid } = parseDomainList(draft, currentSettings[key]);
    const tidied = [...domains, ...invalid].join("\n");
    // Switching to another tab also lands here. Tidying the text then would join the next line to this one.
    if (tidied !== draft.trim() && document.activeElement?.id !== `${key}-domains`) {
      (key === "whitelist" ? setWhitelistDraft : setBlacklistDraft)(tidied);
    }
    // A typo in the only entry must not empty the list: that would switch every site on.
    if (domains.length === 0 && invalid.length > 0) return;
    if (domains.join() !== currentSettings[key].join()) {
      updateSettings({ ...currentSettings, [key]: domains });
    }
  }

  function setCurrentSiteEnabled(enabled: boolean): void {
    const currentSettings = settingsRef.current;
    if (!currentSettings || !currentHostname) {
      return;
    }

    const nextSettings = dependencies.setSiteAllowed(
      currentSettings,
      currentHostname,
      enabled
    );
    setWhitelistDraft(nextSettings.whitelist.join("\n"));
    setBlacklistDraft(nextSettings.blacklist.join("\n"));
    updateSettings(nextSettings);
  }

  function updateSiteCurrency(currency: string | null): void {
    const currentSettings = settingsRef.current;
    if (currentSettings && currentHostname) {
      updateSettings(setSiteCurrency(currentSettings, currentHostname, currency));
      if (parseCurrencies(typedInputRef.current, currency ? { currency, source: "user" } : null).length) {
        updateManualInput(typedInputRef.current);
      } else {
        // "20 $" means nothing without the site's currency. It stays the "20 CAD" it was until now.
        formatManualInput(manualInput);
      }
    }
  }

  function toggleFavorite(currency: string): void {
    const favorites = settingsRef.current?.favoriteCurrencies ?? [];
    updateSetting(
      "favoriteCurrencies",
      favorites.includes(currency)
        ? favorites.filter((code) => code !== currency)
        : [...favorites, currency]
    );
  }

  function updateManualInput(value: string): void {
    typedInputRef.current = value;
    setManualInput(value);
    setManualResult(null);
    setCopyLabel(t("copy"));
    setIsManualConverting(Boolean(value.trim()));
  }

  function formatManualInput(value: string): void {
    const formatted = dependencies.formatManualConversionInput(value);
    // The value is the same, so its result and Copy button stay in place.
    if (formatted !== value) setManualInput(formatted);
  }

  function formatPastedManualInput(): void {
    setTimeout(() => {
      const value = manualInputRef.current?.value;
      if (value !== undefined && mountedRef.current) {
        formatManualInput(value);
      }
    }, 0);
  }

  function copyManualResult(): void {
    if (!manualResult) {
      return;
    }

    void dependencies.copyManualConversion(manualResult.converted).then((copied) => {
      if (!mountedRef.current) {
        return;
      }

      setCopyLabel(t(copied ? "copied" : "copyFailed"));
      setTimeout(() => {
        if (mountedRef.current) {
          setCopyLabel(t("copy"));
        }
      }, COPY_FEEDBACK_DURATION_MS);
    });
  }

  function refreshRates(): void {
    const baseCurrency = settingsRef.current?.targetCurrency;
    if (!baseCurrency) {
      return;
    }

    const statusBase = getGlobalStatusBase(baseCurrency);
    const refreshId = rateRefreshIdRef.current + 1;
    rateRefreshIdRef.current = refreshId;
    setIsRefreshingRates(true);

    const refreshIranian = iranianStatusIsRequired(baseCurrency, manualInput);
    const iranianRequestId = iranianStatusRequestIdRef.current + 1;
    if (refreshIranian) {
      iranianStatusRequestIdRef.current = iranianRequestId;
    }

    const globalRefresh = dependencies.refreshRateStatus(
      statusBase,
      dependencies.refreshExchangeRates
    );
    const iranianRefresh = refreshIranian
      ? dependencies
          .requestIranianBridgeRateDetails({ forceRefresh: true })
          .then((result) => {
            if (iranianStatusRequestIdRef.current === iranianRequestId) {
              setIranianBridgeStatus(getIranianBridgeStatus(result));
            }
          })
          .catch((requestError: unknown) => {
            if (iranianStatusRequestIdRef.current === iranianRequestId) {
              setIranianBridgeStatus(getIranianStatusError(requestError));
            }
          })
      : Promise.resolve();

    void Promise.allSettled([globalRefresh, iranianRefresh])
      .catch(() => undefined)
      .finally(() => {
        if (
          !mountedRef.current ||
          rateRefreshIdRef.current !== refreshId
        ) {
          return;
        }

        if (settingsRef.current?.targetCurrency === baseCurrency) {
          setRateStatus(dependencies.getExchangeRateStatus(statusBase));
        }
        setIsRefreshingRates(false);
        setRateRefreshCount((count) => count + 1);
      });
  }

  function reloadPage(): void {
    void dependencies.reloadActiveTab().then(() => window.close()).catch((reloadError: unknown) => {
      if (mountedRef.current) setError(getErrorMessage(reloadError));
    });
  }

  function openOptionsPage(): void {
    void dependencies.openOptionsPage().catch((openError: unknown) => {
      if (mountedRef.current) {
        setError(getErrorMessage(openError));
      }
    });
  }

  const currentSiteIsAllowed = Boolean(
    settings &&
      currentHostname &&
      dependencies.isDomainAllowed(currentHostname, settings)
  );
  const manualFeedback = settings
    ? getManualFeedback(manualInput, settings, { ...rateStatus, iranianBridgeStatus })
    : null;

  return {
    settings,
    currencies: sortedCurrencies,
    whitelistDraft,
    blacklistDraft,
    error,
    isLoading,
    isSaving,
    currentHostname,
    currentSiteIsAllowed,
    manualInput,
    manualResult,
    manualFeedback,
    isManualConverting,
    copyLabel,
    manualInputRef,
    rateStatus: { ...rateStatus, iranianBridgeStatus },
    isRefreshingRates,
    pageNeedsReload,
    updateSetting,
    updateTargetCurrency,
    updateDomainDraft,
    saveDomains,
    setCurrentSiteEnabled,
    updateSiteCurrency,
    toggleFavorite,
    updateManualInput,
    formatManualInput,
    formatPastedManualInput,
    copyManualResult,
    refreshRates,
    reloadPage,
    openOptionsPage,
  };
}
