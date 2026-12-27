import { Window } from "happy-dom";
import type { ComponentType } from "react";
import type { Root } from "react-dom/client";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import type { UserSettings } from "../types/settings";

const STORAGE_KEY = "euc-settings";

const initialSettings: UserSettings = {
  targetCurrency: "EUR",
  enabled: true,
  converterMode: "currencies",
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

function cloneSettings(settings: UserSettings): UserSettings {
  return {
    ...settings,
    whitelist: [...settings.whitelist],
    blacklist: [...settings.blacklist],
    favoriteCurrencies: [...settings.favoriteCurrencies],
    siteCurrencies: { ...settings.siteCurrencies },
  };
}

function expect(condition: unknown, description: string): asserts condition {
  if (!condition) {
    throw new Error(description);
  }
}

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${description}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`
    );
  }
}

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);

  expect(element, `Expected to find ${selector}`);
  return element;
}

const browserWindow = new Window({
  url: "chrome-extension://ehinium/index.html",
});

for (const [name, value] of Object.entries({
  window: browserWindow,
  self: browserWindow,
  document: browserWindow.document,
  navigator: browserWindow.navigator,
  Node: browserWindow.Node,
  Element: browserWindow.Element,
  HTMLElement: browserWindow.HTMLElement,
  HTMLFormElement: browserWindow.HTMLFormElement,
  HTMLInputElement: browserWindow.HTMLInputElement,
  HTMLSelectElement: browserWindow.HTMLSelectElement,
  HTMLTextAreaElement: browserWindow.HTMLTextAreaElement,
  DOMRect: browserWindow.DOMRect,
  DocumentFragment: browserWindow.DocumentFragment,
  Event: browserWindow.Event,
  CustomEvent: browserWindow.CustomEvent,
  MouseEvent: browserWindow.MouseEvent,
  PointerEvent: browserWindow.PointerEvent,
  KeyboardEvent: browserWindow.KeyboardEvent,
  MutationObserver: browserWindow.MutationObserver,
  getComputedStyle: browserWindow.getComputedStyle.bind(browserWindow),
  requestAnimationFrame: browserWindow.requestAnimationFrame.bind(browserWindow),
  cancelAnimationFrame: browserWindow.cancelAnimationFrame.bind(browserWindow),
})) {
  Object.defineProperty(globalThis, name, {
    configurable: true,
    value,
  });
}

Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
  configurable: true,
  value: true,
});

class TestResizeObserver implements ResizeObserver {
  disconnect(): void {}
  observe(): void {}
  unobserve(): void {}
}

Object.defineProperty(globalThis, "ResizeObserver", {
  configurable: true,
  value: TestResizeObserver,
});

for (const [name, value] of Object.entries({
  scrollIntoView: (): void => undefined,
  hasPointerCapture: (): boolean => false,
  setPointerCapture: (): void => undefined,
  releasePointerCapture: (): void => undefined,
})) {
  Object.defineProperty(browserWindow.HTMLElement.prototype, name, {
    configurable: true,
    value,
  });
}

let storedSettings = cloneSettings(initialSettings);
let storageReadCount = 0;
let storageWriteCount = 0;
let openOptionsPageCount = 0;
let clipboardWriteCount = 0;
let contentScriptAnswers = true;
const reloadedTabs: number[] = [];
const storageListeners = new Set<(changes: Record<string, { newValue?: unknown }>, area: string) => void>();
let resolveFirstStorageRead!: () => void;
const firstStorageReadGate = new Promise<void>((resolve) => {
  resolveFirstStorageRead = resolve;
});

const chromeStub = {
  runtime: {
    async openOptionsPage(): Promise<void> {
      openOptionsPageCount += 1;
    },
  },
  storage: {
    sync: {
      async get(): Promise<Record<string, UserSettings>> {
        storageReadCount += 1;

        if (storageReadCount === 1) {
          await firstStorageReadGate;
        }

        return { [STORAGE_KEY]: cloneSettings(storedSettings) };
      },
      async set(values: Record<string, UserSettings>): Promise<void> {
        storageWriteCount += 1;
        storedSettings = cloneSettings(values[STORAGE_KEY]);
      },
    },
    onChanged: {
      addListener: (listener: (changes: Record<string, { newValue?: unknown }>, area: string) => void) =>
        storageListeners.add(listener),
      removeListener: (listener: (changes: Record<string, { newValue?: unknown }>, area: string) => void) =>
        storageListeners.delete(listener),
    },
  },
  tabs: {
    async query(): Promise<Array<{ id: number; url: string }>> {
      return [{ id: 7, url: "https://shop.example.com/product" }];
    },
    async reload(tabId: number): Promise<void> {
      reloadedTabs.push(tabId);
    },
    async sendMessage(_tabId: number, message: { type?: string }): Promise<unknown> {
      if (message.type === "diagnostics:get-report") {
        return { ok: true, report: null };
      }
      if (!contentScriptAnswers) throw new Error("Receiving end does not exist.");
      return undefined;
    },
  },
};

Object.defineProperty(globalThis, "chrome", {
  configurable: true,
  value: chromeStub,
});

Object.defineProperty(browserWindow.navigator, "clipboard", {
  configurable: true,
  value: {
    async writeText(): Promise<void> {
      clipboardWriteCount += 1;
    },
  },
});

let networkRequestCount = 0;
let allowRateRequests = false;

Object.defineProperty(globalThis, "fetch", {
  configurable: true,
  value: async () => {
    networkRequestCount += 1;

    if (!allowRateRequests) {
      throw new Error("Unexpected network request in popup integration test");
    }

    return {
      ok: true,
      status: 200,
      statusText: "OK",
      async json() {
        return [
          {
            date: "2026-07-10",
            base: "USD",
            quote: "EUR",
            rate: 0.92,
          },
        ];
      },
    };
  },
});

const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");

async function waitFor(
  assertion: () => void,
  description: string,
  timeoutMs = 2_000
): Promise<void> {
  const startedAt = Date.now();
  let lastError: unknown;

  while (Date.now() - startedAt < timeoutMs) {
    try {
      assertion();
      return;
    } catch (error) {
      lastError = error;
    }

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }

  throw new Error(
    `${description}: ${lastError instanceof Error ? lastError.message : "timed out"}`
  );
}

function setNativeValue(
  control: HTMLInputElement | HTMLSelectElement,
  value: string
): void {
  const descriptor = Object.getOwnPropertyDescriptor(
    Object.getPrototypeOf(control),
    "value"
  );

  expect(descriptor?.set, `Expected a native value setter for #${control.id}`);
  descriptor.set.call(control, value);
}

async function changeValue(
  control: HTMLInputElement | HTMLSelectElement,
  value: string,
  eventType: "change" | "input"
): Promise<void> {
  await act(async () => {
    setNativeValue(control, value);
    control.dispatchEvent(
      new browserWindow.Event(eventType, { bubbles: true }) as unknown as Event
    );
  });
}

async function press(target: Element, key: string): Promise<boolean> {
  const event = new browserWindow.KeyboardEvent("keydown", { bubbles: true, cancelable: true, key });
  await act(async () => {
    target.dispatchEvent(event as unknown as KeyboardEvent);
  });
  return event.defaultPrevented;
}

async function click(element: HTMLElement): Promise<void> {
  await act(async () => {
    element.focus();
    element.click();
  });
}

function getButton(name: string): HTMLButtonElement {
  const button = Array.from(document.querySelectorAll("button")).find(
    (candidate) => candidate.textContent?.trim() === name
  );
  expect(button, `Expected button named ${name}`);
  return button;
}

const searchSelector = 'input[role="combobox"]';

const vite = await createServer({
  appType: "custom",
  configFile: false,
  logLevel: "silent",
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("../", import.meta.url)),
    },
  },
  define: { __EUC_DIAGNOSTICS__: "true" },
  root: process.cwd(),
  server: { middlewareMode: true, watch: { ignored: ["**/performance-audits/**"] } },
});

let activeRoot: Root | null = null;

try {
  const popupModule = (await vite.ssrLoadModule("/src/popup/App.tsx")) as {
    default: ComponentType;
  };
  const App = popupModule.default;

  function mountApp(): Root {
    const container = document.createElement("div");
    document.body.replaceChildren(container);
    const root = createRoot(container);
    activeRoot = root;
    return root;
  }

  let root = mountApp();

  await act(async () => {
    root.render(createElement(App));
  });

  expect(
    document.querySelector('[role="status"]')?.textContent?.includes("Loading settings"),
    "Popup should expose its initial loading state"
  );
  resolveFirstStorageRead();

  await waitFor(
    () => expect(document.querySelector("main section"), "Settings did not load"),
    "settings load"
  );

  expectEqual(document.querySelector("h1")?.textContent?.trim(), "ehinium Universal Converter", "popup product name");
  expect(document.querySelector(".diagnostics-panel"), "Diagnostics panel keeps its compile-time-enabled place");
  for (const id of ["conversion-mode", "extension-enabled", "badge-visibility", "unit-system", "whitelist-domains"]) {
    expect(!document.querySelector(`#${id}`), `#${id} belongs to the settings page`);
  }

  // Current state
  const currencyButton = (): HTMLButtonElement => getElement<HTMLButtonElement>("#target-currency");
  const siteStatus = (): string => getElement("#site-status").textContent ?? "";
  expectEqual(currencyButton().textContent, "Convert prices toEUREuro", "current target currency");
  expect(getElement<HTMLButtonElement>("#current-site-enabled").labels[0]?.textContent?.includes("shop.example.com"), "site switch is named after the site");
  expectEqual(siteStatus(), "Converting prices only", "site status names what is converted");

  await click(getButton("Settings"));
  expectEqual(openOptionsPageCount, 1, "Settings opens the settings page");

  // Site switch: saves, keeps focus, stays usable
  const siteSwitch = getElement<HTMLButtonElement>("#current-site-enabled");
  await click(siteSwitch);
  expectEqual(document.activeElement === siteSwitch && !siteSwitch.disabled, true, "site switch keeps focus while saving");
  await waitFor(() => expectEqual(storedSettings.blacklist, ["shop.example.com"], "stored site rule"), "site switch off");
  expectEqual(siteStatus(), "Off on this site", "blocked site status");
  await click(siteSwitch);
  await waitFor(() => expectEqual(storedSettings.blacklist, [], "removed site rule"), "site switch on");

  // Everywhere switch
  const globalButton = getButton("Turn off on all sites");
  await click(globalButton);
  await waitFor(() => expectEqual(storedSettings.enabled, false, "stored disabled state"), "turn off everywhere");
  expectEqual(document.activeElement?.textContent, "Turn on", "the same button turns conversion back on");
  expect(!document.querySelector("#current-site-enabled"), "no site switch while everything is off");
  expect(
    !currencyButton().disabled && !getElement<HTMLInputElement>("#manual-conversion-input").disabled,
    "currency and manual conversion stay usable while pages are off"
  );
  await click(getButton("Turn on"));
  await waitFor(() => expectEqual(storedSettings.enabled, true, "stored enabled state"), "turn on");

  // Currency picker: open, search without accents, leave with Escape
  await click(currencyButton());
  expect(document.activeElement === getElement(searchSelector), "picker focuses its search field");
  await changeValue(getElement<HTMLInputElement>(searchSelector), "zloty", "input");
  expectEqual(
    Array.from(document.querySelectorAll('[role="row"]'), (row) => row.textContent),
    ["PLNPolish Złoty"],
    "search ignores accents"
  );
  await changeValue(getElement<HTMLInputElement>(searchSelector), "qqq", "input");
  expect(document.body.textContent?.includes("No currency matches “qqq”"), "empty search result explains itself");
  expectEqual(await press(getElement(searchSelector), "Escape"), true, "Escape closes the picker, not the popup");
  expect(document.activeElement === currencyButton(), "focus returns to the currency button");
  expectEqual(storedSettings.targetCurrency, "EUR", "leaving the picker changes nothing");

  // Favorites: starred with the keyboard, the list stays open and the row stays where it is
  const rows = (): Array<string | null> => Array.from(document.querySelectorAll('[role="row"]'), (row) => row.textContent);
  const activeId = (): string => getElement(searchSelector).getAttribute("aria-activedescendant") ?? "";
  await click(currencyButton());
  const rowsBefore = rows();
  await press(getElement(searchSelector), "ArrowDown");
  await press(getElement(searchSelector), "ArrowRight");
  const star = document.getElementById(activeId());
  expectEqual(star?.getAttribute("aria-label"), "Favorite: USD", "the forward key moves to the star");
  await press(getElement(searchSelector), "Enter");
  await waitFor(() => expectEqual(storedSettings.favoriteCurrencies, ["USD"], "stored favorite"), "star with the keyboard");
  expectEqual(star?.getAttribute("aria-pressed"), "true", "the star shows its state");
  expectEqual(rows(), rowsBefore, "rows stay in place while the list is open");
  await click(getElement('button[aria-label="Favorite: TRY"]'));
  await waitFor(() => expectEqual(storedSettings.favoriteCurrencies, ["USD", "TRY"], "second favorite"), "star with the pointer");
  expectEqual(storedSettings.targetCurrency, "EUR", "starring a currency does not choose it");
  await press(getElement(searchSelector), "Escape");
  await click(currencyButton());
  expectEqual(
    Array.from(document.querySelectorAll('[role="rowgroup"]'), (group) => group.getAttribute("aria-label")),
    [null, "Favorites", "More currencies"],
    "favorites replace the common currencies"
  );
  expectEqual(rows().slice(0, 3), ["EUREuro", "USDUnited States Dollar", "TRYTurkish Lira"], "favorites come right after the current currency");
  await click(getElement('button[aria-label="Favorite: TRY"]'));
  await waitFor(() => expectEqual(storedSettings.favoriteCurrencies, ["USD"], "removed favorite"), "unstar");
  await click(getElement('button[aria-label="Favorite: TWD"]'));
  await changeValue(getElement<HTMLInputElement>(searchSelector), "new", "input");
  expect(rows()[0]?.startsWith("NZD") && activeId().endsWith("-NZD"), "the first result is highlighted, not the one just starred");
  await press(getElement(searchSelector), "Escape");

  // The currency of the site
  const siteCurrencyButton = (): HTMLButtonElement => getElement('button[aria-label^="Prices here are in"]');
  expectEqual(siteCurrencyButton().textContent, "Automatic", "the currency is detected by default");
  await click(siteCurrencyButton());
  expect(document.body.textContent?.includes("For signs that several currencies share, such as $ or kr."), "the choice is explained");
  expect(!document.querySelector('[aria-selected="true"]'), "no currency is marked while it is automatic");
  await changeValue(getElement<HTMLInputElement>(searchSelector), "cad", "input");
  await press(getElement(searchSelector), "Enter");
  await waitFor(() => expectEqual(storedSettings.siteCurrencies, { "shop.example.com": "CAD" }, "stored site currency"), "site currency");
  expectEqual(storedSettings.targetCurrency, "EUR", "the target currency stays");
  expectEqual(siteCurrencyButton().textContent, "CAD", "the choice is shown");
  expect(document.activeElement === siteCurrencyButton(), "focus returns to the site currency");
  const currentSwitch = (): HTMLButtonElement => getElement("#current-site-enabled");
  currentSwitch().focus();
  await click(currentSwitch());
  await click(currentSwitch());
  expect(siteCurrencyButton() && document.activeElement === currentSwitch(), "the switch keeps focus when the site currency comes back");
  await changeValue(getElement<HTMLInputElement>("#manual-conversion-input"), "20 $", "input");
  await act(async () => { getElement("#manual-conversion-input").dispatchEvent(new browserWindow.FocusEvent("focusout", { bubbles: true }) as unknown as Event); });
  await click(getButton("Reset"));
  expectEqual(getElement<HTMLInputElement>("#manual-conversion-input").value, "20 CAD", "a price that only this currency explains stays converted");
  const chooseCad = async (): Promise<void> => {
    await click(siteCurrencyButton());
    await changeValue(getElement<HTMLInputElement>(searchSelector), "cad", "input");
    await press(getElement(searchSelector), "Enter");
  };
  await chooseCad();
  await click(getButton("Reset"));
  expectEqual(getElement<HTMLInputElement>("#manual-conversion-input").value, "20 CAD", "also when it was chosen a second time");
  await chooseCad();
  await changeValue(getElement<HTMLInputElement>("#manual-conversion-input"), "$20.00", "input");
  await act(async () => { getElement("#manual-conversion-input").dispatchEvent(new browserWindow.FocusEvent("focusout", { bubbles: true }) as unknown as Event); });
  expectEqual(getElement<HTMLInputElement>("#manual-conversion-input").value, "20 CAD", "a price of this site is typed in its currency");
  siteCurrencyButton().focus();
  await click(getButton("Reset"));
  expectEqual(getElement<HTMLInputElement>("#manual-conversion-input").value, "$20.00", "the typed price is read again in the other currency");
  await waitFor(() => expectEqual(storedSettings.siteCurrencies, {}, "no site currency"), "back to automatic");
  expect(document.activeElement === siteCurrencyButton(), "focus stays next to the removed Reset button");
  expect(!document.body.textContent?.includes("Reset"), "nothing to reset while it is automatic");
  await changeValue(getElement<HTMLInputElement>("#manual-conversion-input"), "", "input");
  networkRequestCount = 0;

  // Typing outside a field starts a search
  await press(currencyButton(), "j");
  expectEqual(getElement<HTMLInputElement>(searchSelector).value, "j", "typed letter starts the search");
  await click(getElement<HTMLButtonElement>('button[aria-label="Back"]'));

  // Changes made elsewhere show up here
  await act(async () => {
    storedSettings = { ...storedSettings, targetCurrency: "SEK", blacklist: ["example.com"] };
    storageListeners.forEach((listener) => listener({ [STORAGE_KEY]: { newValue: storedSettings } }, "sync"));
  });
  expect(currencyButton().textContent?.includes("SEK"), "a change from the settings page is shown");
  expectEqual(siteStatus(), "Off by your rule for example.com. Turning it on removes that rule.", "wider rule is named");
  storedSettings = { ...cloneSettings(initialSettings), converterMode: "everything" };

  await act(async () => {
    root.unmount();
  });
  activeRoot = null;

  // A tab that was open before the extension was installed
  contentScriptAnswers = false;
  root = mountApp();
  await act(async () => {
    root.render(createElement(App));
  });
  await waitFor(() => expect(siteStatus().includes("Reload this page"), "reload hint"), "missing content script");
  browserWindow.close = () => undefined as never;
  await click(getButton("Reload page"));
  expectEqual(reloadedTabs, [7], "Reload page reloads the active tab");
  contentScriptAnswers = true;
  await act(async () => {
    root.unmount();
  });
  activeRoot = null;

  root = mountApp();
  await act(async () => {
    root.render(createElement(App));
  });
  await waitFor(() => expectEqual(siteStatus(), "Converting prices and units", "remounted settings"), "settings remount");
  expect(storageReadCount >= 3, "Remount should reload settings from Chrome storage");
  expect(storageWriteCount >= 4, "Interactive changes should auto-save to storage");

  const manualInput = getElement<HTMLInputElement>("#manual-conversion-input");
  expectEqual(manualInput.type, "text", "manual converter native input type");
  expectEqual(manualInput.disabled, false, "manual converter enabled state");
  expectEqual(manualInput.getAttribute("aria-invalid"), "false", "empty input validity");
  expect(
    document.querySelector("#manual-conversion-state")?.textContent?.includes(
      "Type an amount with its currency or unit."
    ),
    "Manual converter should explain its empty state"
  );

  await changeValue(manualInput, "100", "input");
  expect(
    document.querySelector("#manual-conversion-state")?.textContent?.includes("Converting"),
    "Manual converter should expose its loading state"
  );
  await waitFor(
    () => {
      expectEqual(
        manualInput.getAttribute("aria-invalid"),
        "false",
        "incomplete input validity"
      );
      expect(
        document.querySelector("#manual-conversion-state")?.textContent?.includes(
          "Add a currency or unit"
        ),
        "Manual converter should guide an incomplete value without marking an error"
      );
    },
    "manual incomplete state"
  );

  await changeValue(manualInput, "100 EUR", "input");
  await waitFor(
    () => {
      expectEqual(
        manualInput.getAttribute("aria-invalid"),
        "false",
        "same-target input validity"
      );
      expect(
        document.querySelector("#manual-conversion-state")?.textContent?.includes(
          "Already in EUR"
        ),
        "Manual converter should explain a valid no-op value"
      );
    },
    "manual same-target state"
  );
  expectEqual(networkRequestCount, 0, "same-target conversion network isolation");

  allowRateRequests = true;
  await click(currencyButton());
  await changeValue(getElement<HTMLInputElement>(searchSelector), "united states", "input");
  await press(getElement(searchSelector), "Enter");
  await waitFor(
    () => expectEqual(storedSettings.targetCurrency, "USD", "stored target currency"),
    "target-currency persistence"
  );
  await waitFor(
    () =>
      expectEqual(
        document.querySelector("output")?.textContent,
        "$108.70",
        "100 EUR manual conversion result"
      ),
    "manual currency result"
  );
  // The picker replaced the home view, so the field is a new element with the same text.
  const currentInput = getElement<HTMLInputElement>("#manual-conversion-input");
  expectEqual(currentInput.value, "100 EUR", "typed value survives a currency change");

  const copyButton = getButton("Copy");
  await act(async () => {
    copyButton.click();
  });
  await waitFor(
    () => expect(copyButton.textContent?.includes("Copied"), "Copy feedback should be announced in the control name"),
    "manual copy feedback"
  );
  expectEqual(clipboardWriteCount, 1, "manual copy clipboard write");

  await changeValue(currentInput, "180 cm", "input");
  await waitFor(
    () =>
      expectEqual(
        document.querySelector("output")?.textContent,
        "70.87 in",
        "180 cm manual conversion result"
      ),
    "manual unit result"
  );

  await changeValue(currentInput, "۱۰۰", "input");
  expectEqual(currentInput.getAttribute("aria-invalid"), "false", "Persian digits are the start of a value too");

  await changeValue(currentInput, "definitely not convertible", "input");
  await waitFor(
    () => {
      expectEqual(currentInput.getAttribute("aria-invalid"), "true", "invalid input state");
      expect(
        document.querySelector("#manual-conversion-state")?.textContent?.includes(
          "That isn't a value we can convert"
        ),
        "Manual converter should explain its unsupported state"
      );
    },
    "manual invalid state"
  );

  await changeValue(currentInput, "", "input");
  await waitFor(
    () => {
      expectEqual(currentInput.getAttribute("aria-invalid"), "false", "cleared input state");
      expect(
        document.querySelector("#manual-conversion-state")?.textContent?.includes(
          "Type an amount with its currency or unit."
        ),
        "Manual converter should restore its empty state"
      );
    },
    "manual cleared state"
  );

  expectEqual(
    networkRequestCount,
    2,
    "manual conversion primary and supplemental request count"
  );

  await act(async () => {
    root.unmount();
  });
  activeRoot = null;
} finally {
  if (activeRoot) {
    await act(async () => {
      activeRoot?.unmount();
    });
  }

  await vite.close();
  browserWindow.close();
}
