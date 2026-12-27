import { t } from "../i18n";
import { getSiteCurrency } from "../services/domainRules";
import { getExchangeRates, getExchangeRateStatus } from "../services/rates";
import { getManualConversion } from "../services/selectedTextConverter";
import { getSettings, saveInitialSettings } from "../services/settings";
import { defaultSettings, firstRunSettings } from "../utils/defaultSettings";
import { getSupportedHostname } from "../services/siteControls";
import { getManualFeedback } from "../settings/manualFeedback";
import type {
  ExtensionMessage,
  GetIranianBridgeRateMessage,
  GetIranianBridgeRateResponse,
} from "../shared/messages";
import type { IranianBridgeRate } from "../types/rates";
import { setActiveCurrencyContext } from "../utils/currencyParser";
import { createIranianBridgeMessageHandler } from "./iranianBridgeHandler";

const CONTEXT_MENU_ID = "ehinium-convert-selection";
const iranianBridgeMessageHandler = createIranianBridgeMessageHandler({
  apiUrl: __EUC_IRANIAN_RATES_API_URL__,
  token: __EUC_IRANIAN_RATES_TOKEN__,
});

// The background can't send itself a message, so it asks its own handler.
async function getIranianBridge(): Promise<IranianBridgeRate> {
  const response = await iranianBridgeMessageHandler({ type: "GET_IRANIAN_BRIDGE_RATE" });
  if (!response?.ok) throw new Error(response?.error ?? "Iranian rates are unavailable");
  return response.rate;
}

function createContextMenu(): void {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: t("contextMenuTitle"),
      contexts: ["selection"],
    });
  });
}

/** Asks for the currency and units once. A browser that already synced its settings has nothing to ask. */
async function startFirstRun(): Promise<void> {
  // Unsaved settings are no reason to skip the question: answering it saves them.
  if (await saveInitialSettings(firstRunSettings).catch(() => true)) {
    await chrome.tabs.create({ url: chrome.runtime.getURL("settings.html?setup") });
  }
}

function isExtensionMessage(message: unknown): message is ExtensionMessage {
  if (typeof message !== "object" || message === null) {
    return false;
  }

  const type = (message as Record<string, unknown>).type;
  return (
    type === "PING" ||
    type === "GET_SETTINGS" ||
    type === "SHOW_MANUAL_CONVERSION"
  );
}

function isIranianBridgeMessage(
  message: unknown
): message is GetIranianBridgeRateMessage {
  return (
    typeof message === "object" &&
    message !== null &&
    (message as Record<string, unknown>).type === "GET_IRANIAN_BRIDGE_RATE"
  );
}

async function handleContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab
): Promise<void> {
  if (info.menuItemId !== CONTEXT_MENU_ID || !info.selectionText || tab?.id === undefined) {
    return;
  }

  try {
    const settings = await getSettings();
    let tomanRateFailed = false;
    const siteCurrency = getSiteCurrency(getSupportedHostname(tab.url) ?? "", settings.siteCurrencies);
    setActiveCurrencyContext(siteCurrency ? { currency: siteCurrency, source: "user" } : null);
    const result = await getManualConversion(
      info.selectionText,
      // An explicit request is answered even where pages are left alone.
      { ...settings, enabled: true, converterMode: "everything" },
      {
        async getRates(baseCurrency) {
          return (await getExchangeRates(baseCurrency)).rates;
        },
        getIranianBridge: () =>
          getIranianBridge().catch((error: unknown) => {
            tomanRateFailed = true;
            throw error;
          }),
      }
    );

    await chrome.tabs.sendMessage(tab.id, {
      type: "SHOW_MANUAL_CONVERSION",
      message: result
        ? `${result.source} = ${result.converted}`
        : getManualFeedback(
            info.selectionText,
            settings,
            {
              // The other rates are never stored in toman.
              ...getExchangeRateStatus(settings.targetCurrency === "IRT" ? "USD" : settings.targetCurrency),
              iranianBridgeStatus: { state: tomanRateFailed ? "unavailable" : "not-required" },
            }
          ).message,
      copyValue: result?.converted ?? null,
    } satisfies ExtensionMessage);
  } catch {
    // Pages without the content script, such as chrome:// pages, have nowhere to show an answer.
  }
}

chrome.runtime.onInstalled.addListener(({ reason }) => {
  createContextMenu();
  if (reason === "install") void startFirstRun();
  // For people who never changed a setting. Installing on their second computer would otherwise find
  // nothing stored, and its first-run units would sync to this one.
  if (reason === "update") void saveInitialSettings(defaultSettings).catch(() => undefined);
});
chrome.runtime.onStartup.addListener(createContextMenu);
chrome.contextMenus.onClicked.addListener((info, tab) => {
  void handleContextMenuClick(info, tab);
});

chrome.runtime.onMessage.addListener((message: unknown, _sender, sendResponse) => {
  if (isIranianBridgeMessage(message)) {
    void iranianBridgeMessageHandler(message).then(
      (response) => {
        if (response !== undefined) {
          sendResponse(response);
        }
      },
      () => {
        sendResponse({
          ok: false,
          error: "Iranian rates are unavailable",
        } satisfies GetIranianBridgeRateResponse);
      }
    );
    return true;
  }

  if (!isExtensionMessage(message)) {
    return false;
  }

  switch (message.type) {
    case "PING":
      sendResponse({ ok: true });
      return false;
    case "GET_SETTINGS":
    case "SHOW_MANUAL_CONVERSION":
      return false;
  }
});
