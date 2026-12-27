import { Window } from "happy-dom";
import { fileURLToPath } from "node:url";
import type { ComponentType, ReactNode } from "react";
import type { Root } from "react-dom/client";
import react from "@vitejs/plugin-react";
import { createServer } from "vite";
import type { UserSettings } from "../types/settings";

const SETTINGS_KEY = "euc-settings";
const THEME_KEY = "euc-theme";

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

function expect(condition: unknown, description: string): asserts condition {
  if (!condition) throw new Error(description);
}

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${description}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`);
  }
}

function getElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  expect(element, `Expected to find ${selector}`);
  return element;
}

function getButton(name: string): HTMLButtonElement {
  const button = Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
    (candidate) => candidate.textContent?.trim() === name
  );
  expect(button, `Expected button named ${name}`);
  return button;
}

function getToggle(name: string): HTMLInputElement {
  const toggle = Array.from(document.querySelectorAll<HTMLLabelElement>("label")).find(
    (candidate) => candidate.textContent?.trim() === name
  )?.querySelector<HTMLInputElement>('[data-slot="radio-group-item"]');
  expect(toggle, `Expected toggle named ${name}`);
  return toggle;
}

async function chooseSelect(id: string, label: string, expectedOptionCount?: number): Promise<void> {
  const trigger = getElement<HTMLButtonElement>(`#${id}`);
  await act(async () => {
    trigger.dispatchEvent(new browserWindow.PointerEvent("pointerdown", {
      bubbles: true,
      button: 0,
      pointerType: "mouse",
    }) as unknown as PointerEvent);
  });
  const option = Array.from(document.querySelectorAll<HTMLElement>('[data-slot="select-item"]')).find(
    (candidate) => candidate.textContent?.trim() === label
  );
  if (expectedOptionCount !== undefined) {
    expectEqual(document.querySelectorAll('[data-slot="select-item"]').length, expectedOptionCount, `${id} option count`);
  }
  expect(option, `Expected ${id} option ${label}`);
  await act(async () => {
    option.focus();
    option.dispatchEvent(new browserWindow.KeyboardEvent("keydown", {
      bubbles: true,
      key: "Enter",
      code: "Enter",
    }) as unknown as KeyboardEvent);
  });
}

const browserWindow = new Window({ url: "chrome-extension://ehinium/settings.html" });

for (const [name, value] of Object.entries({
  window: browserWindow,
  self: browserWindow,
  document: browserWindow.document,
  navigator: browserWindow.navigator,
  Node: browserWindow.Node,
  Element: browserWindow.Element,
  HTMLElement: browserWindow.HTMLElement,
  HTMLButtonElement: browserWindow.HTMLButtonElement,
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
  Object.defineProperty(globalThis, name, { configurable: true, value });
}

let lastScrolledSectionId: string | null = null;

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
  hasPointerCapture: (): boolean => false,
  setPointerCapture: (): void => undefined,
  releasePointerCapture: (): void => undefined,
})) {
  Object.defineProperty(browserWindow.HTMLElement.prototype, name, {
    configurable: true,
    value,
  });
}
Object.defineProperty(browserWindow.Element.prototype, "scrollIntoView", {
  configurable: true,
  value(this: Element) {
    lastScrolledSectionId = this.id;
  },
});

Object.defineProperty(globalThis, "IS_REACT_ACT_ENVIRONMENT", {
  configurable: true,
  value: true,
});

const mediaListeners = new Set<(event: { matches: boolean }) => void>();
Object.defineProperty(browserWindow, "matchMedia", {
  configurable: true,
  value: () => ({
    matches: false,
    media: "(prefers-color-scheme: dark)",
    onchange: null,
    addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => mediaListeners.add(listener),
    removeEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => mediaListeners.delete(listener),
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => true,
  }),
});

let storedSettings = structuredClone(initialSettings);
let storedTheme = "system";
let settingsWriteCount = 0;
let themeWriteCount = 0;
let networkRequestCount = 0;
let holdNextSettingsWrite = false;
let releaseSettingsWrite: (() => void) | null = null;
let failNextSettingsWrite = false;
const storageListeners = new Set<(changes: Record<string, { newValue?: unknown }>, area: string) => void>();

const chromeStub = {
  runtime: {
    getManifest: () => ({ version: "0.2.1" }),
    openOptionsPage: async () => undefined,
  },
  storage: {
    sync: {
      async get(key: string): Promise<Record<string, unknown>> {
        if (key === THEME_KEY) return { [THEME_KEY]: storedTheme };
        return { [SETTINGS_KEY]: structuredClone(storedSettings) };
      },
      async set(values: Record<string, unknown>): Promise<void> {
        if (THEME_KEY in values) {
          storedTheme = String(values[THEME_KEY]);
          themeWriteCount += 1;
          storageListeners.forEach((listener) => listener({ [THEME_KEY]: { newValue: storedTheme } }, "sync"));
          return;
        }

        if (failNextSettingsWrite) {
          failNextSettingsWrite = false;
          throw new Error("Simulated settings save failure");
        }

        if (holdNextSettingsWrite) {
          holdNextSettingsWrite = false;
          await new Promise<void>((resolve) => { releaseSettingsWrite = resolve; });
        }

        storedSettings = structuredClone(values[SETTINGS_KEY] as UserSettings);
        settingsWriteCount += 1;
      },
    },
    onChanged: {
      addListener(listener: (changes: Record<string, { newValue?: unknown }>, area: string) => void) {
        storageListeners.add(listener);
      },
      removeListener(listener: (changes: Record<string, { newValue?: unknown }>, area: string) => void) {
        storageListeners.delete(listener);
      },
    },
  },
  tabs: {
    async query(): Promise<Array<{ id: number; url: string }>> {
      return [{ id: 9, url: "https://shop.example.com/product" }];
    },
    async sendMessage(): Promise<void> {
      return undefined;
    },
  },
};

Object.defineProperty(globalThis, "chrome", { configurable: true, value: chromeStub });
Object.defineProperty(globalThis, "fetch", {
  configurable: true,
  value: async () => {
    networkRequestCount += 1;
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      async json() {
        return [{ date: "2026-07-10", base: "USD", quote: "EUR", rate: 0.92 }];
      },
    };
  },
});

const { act, createElement } = await import("react");
const { createRoot } = await import("react-dom/client");

async function waitFor(assertion: () => void, description: string, timeoutMs = 2_000): Promise<void> {
  const startedAt = Date.now();
  let lastError: unknown;
  while (Date.now() - startedAt < timeoutMs) {
    try {
      assertion();
      return;
    } catch (error) {
      lastError = error;
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 10));
      });
    }
  }
  throw new Error(`${description}: ${String(lastError)}`);
}

function setNativeValue(control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string): void {
  const prototype = control instanceof browserWindow.HTMLSelectElement
    ? browserWindow.HTMLSelectElement.prototype
    : control instanceof browserWindow.HTMLTextAreaElement
      ? browserWindow.HTMLTextAreaElement.prototype
      : browserWindow.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
  expect(setter, "Expected native value setter");
  setter.call(control, value);
}

async function changeValue(
  control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement,
  value: string,
  eventType: "change" | "input"
): Promise<void> {
  await act(async () => {
    setNativeValue(control, value);
    control.dispatchEvent(new browserWindow.Event(eventType, { bubbles: true }) as unknown as Event);
  });
}

async function openSection(name: string): Promise<void> {
  const button = getButton(name);
  const sectionId = name.toLowerCase().replace(" ", "-");
  await act(async () => { button.click(); });
  await waitFor(
    () => {
      expectEqual(button.getAttribute("aria-current"), "location", `${name} active navigation state`);
      expectEqual(lastScrolledSectionId, sectionId, `${name} scroll target`);
      expectEqual(document.activeElement?.id, sectionId, `${name} receives focus`);
    },
    `${name} navigation`
  );
}

const vite = await createServer({
  appType: "custom",
  configFile: false,
  logLevel: "silent",
  plugins: [react()],
  resolve: { alias: { "@": fileURLToPath(new URL("../", import.meta.url)) } },
  define: { __EUC_DIAGNOSTICS__: "false" },
  root: process.cwd(),
  server: { middlewareMode: true, watch: { ignored: ["**/performance-audits/**"] } },
});

let root: Root | null = null;

try {
  const appModule = (await vite.ssrLoadModule("/src/options/App.tsx")) as { default: ComponentType };
  const themeModule = (await vite.ssrLoadModule("/src/components/theme-provider.tsx")) as {
    ThemeProvider: ComponentType<{ children: ReactNode }>;
  };

  const container = document.createElement("div");
  document.body.replaceChildren(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(themeModule.ThemeProvider, null, createElement(appModule.default)));
  });

  await waitFor(() => expect(document.querySelector("#extension-enabled"), "Options settings did not load"), "options load");

  expectEqual(document.querySelector("h1")?.textContent, "Settings for ehinium Universal Converter", "page heading");
  const sectionNames = ["General", "Currencies", "Units", "Website rules", "Appearance", "About"];
  expectEqual(Array.from(document.querySelectorAll("nav button"), (button) => button.textContent?.trim()), sectionNames, "settings navigation");
  expectEqual(Array.from(document.querySelectorAll("section h2"), (heading) => heading.textContent?.trim()), sectionNames, "all sections stay mounted in order");
  expectEqual(getButton("General").getAttribute("aria-current"), "location", "first section starts active");

  // Scrolling highlights the last section that passed the top third of the window
  const tops = { general: -900, currencies: -500, units: -100, "website-rules": 400, appearance: 900, about: 1400 };
  for (const [id, top] of Object.entries(tops)) {
    getElement<HTMLElement>(`#${id}`).getBoundingClientRect = () => ({ top, bottom: top + 300 }) as DOMRect;
  }
  Object.defineProperty(browserWindow, "scrollY", { configurable: true, value: 900 });
  Object.defineProperty(document.documentElement, "scrollHeight", { configurable: true, value: 5000 });
  await act(async () => {
    window.dispatchEvent(new browserWindow.Event("scroll") as unknown as Event);
  });
  expectEqual(getButton("Units").getAttribute("aria-current"), "location", "section follows scrolling");
  await openSection("General");

  const headerStatus = (): string => getElement('header [role="status"]').textContent ?? "";
  expectEqual(headerStatus(), "All changes saved", "save status is in the page header");
  const masterSwitch = getElement<HTMLButtonElement>("#extension-enabled");
  const modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('#conversion-mode [data-slot="radio-group-item"]'));

  // Saving never locks the controls or takes focus away
  holdNextSettingsWrite = true;
  await act(async () => {
    masterSwitch.focus();
    masterSwitch.click();
  });
  await waitFor(() => expectEqual(headerStatus(), "Saving…", "pending status"), "saving status");
  expect(document.activeElement === masterSwitch, "focus stays on the switch while saving");
  expect(!document.querySelector("section :disabled"), "nothing is disabled while saving or while conversion is off");
  await act(async () => { releaseSettingsWrite?.(); });
  await waitFor(() => expectEqual(storedSettings.enabled, false, "master disable persistence"), "master disable");
  await act(async () => { masterSwitch.click(); });
  await waitFor(() => expectEqual(storedSettings.enabled, true, "master enable persistence"), "master enable");
  await act(async () => { modeButtons[1]?.click(); });
  await waitFor(() => expectEqual(storedSettings.converterMode, "units", "units mode persistence"), "units mode save");
  await act(async () => { modeButtons[2]?.click(); });
  await waitFor(() => expectEqual(storedSettings.converterMode, "everything", "everything mode persistence"), "everything mode save");

  await openSection("Currencies");
  const currencyButton = getElement<HTMLButtonElement>("#target-currency");
  expectEqual(currencyButton.getAttribute("aria-label"), "Target currency: EUR - Euro", "currency button name");
  await act(async () => { currencyButton.click(); });
  const search = getElement<HTMLInputElement>('input[role="combobox"]');
  expectEqual(document.querySelectorAll('[role="row"]').length, 155, "every target currency is offered once");
  await changeValue(search, "us dollar", "input");
  await act(async () => {
    search.dispatchEvent(new browserWindow.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }) as unknown as KeyboardEvent);
  });
  await waitFor(() => expectEqual(storedSettings.targetCurrency, "USD", "target currency persistence"), "target currency save");
  expect(!document.querySelector('input[role="combobox"]'), "choosing a currency closes the list");
  const priceExample = (): string => getElement("#price-format-example").textContent ?? "";
  expectEqual(priceExample(), "$12,345.67", "price format example");
  await act(async () => { getToggle("Short").click(); });
  await waitFor(() => expectEqual(storedSettings.numberFormat, "short", "price format persistence"), "price format save");
  expectEqual(priceExample(), "$12.3K", "the example follows the format");
  await act(async () => { getButton("Refresh").click(); });
  await waitFor(() => expect(networkRequestCount >= 2, "Rate refresh should use configured providers"), "rate refresh requests");
  await waitFor(() => expect(document.querySelector(".rate-status")?.textContent?.includes("Updated just now"), "Rate refresh status"), "rate refresh status");

  await openSection("Units");
  for (const [id, value, key] of [
    ["unit-system", "imperial", "unitSystem"],
    ["length-target", "in", "targetLengthUnit"],
    ["weight-target", "lb", "targetWeightUnit"],
    ["temperature-target", "f", "targetTemperatureUnit"],
  ] as const) {
    const optionLabel = {
      "unit-system": "Imperial",
      "length-target": "Inches (in)",
      "weight-target": "Pounds (lb)",
      "temperature-target": "Fahrenheit (°F)",
    }[id];
    await chooseSelect(id, optionLabel);
    await waitFor(() => expectEqual(String(storedSettings[key]), value, `${key} persistence`), `${key} save`);
  }

  await openSection("Website rules");
  const blurred = async (field: HTMLElement): Promise<void> => {
    await act(async () => {
      field.dispatchEvent(new browserWindow.FocusEvent("focusout", { bubbles: true }) as unknown as FocusEvent);
    });
  };
  const allowField = getElement<HTMLTextAreaElement>("#whitelist-domains");
  const blockField = getElement<HTMLTextAreaElement>("#blacklist-domains");
  await changeValue(allowField, "a", "input");
  await changeValue(allowField, "amazon.com", "input");
  expectEqual(storedSettings.whitelist, [], "a rule is not saved while it is typed");
  expectEqual(headerStatus(), "Website rules not saved yet", "unsaved rules are announced");
  await changeValue(allowField, " https://www.amazon.com/dp/1 \n\n*.ebay.co.uk\nnot-a-site", "input");
  await blurred(allowField);
  await waitFor(() => expectEqual(storedSettings.whitelist, ["www.amazon.com", "ebay.co.uk"], "addresses are reduced to sites"), "allow list save");
  expect(getElement("#whitelist-domains-description").textContent?.includes("Not saved: not-a-site"), "invalid entry is named");
  expectEqual(allowField.getAttribute("aria-invalid"), "true", "invalid entry marks the field");
  await changeValue(blockField, "example.com\nblocked.test", "input");
  await blurred(blockField);
  await waitFor(() => expectEqual(storedSettings.blacklist, ["example.com", "blocked.test"], "block list persistence"), "block list save");

  await changeValue(blockField, "nonsense", "input");
  await blurred(blockField);
  expect(getElement("#blacklist-domains-description").textContent?.includes("Not saved: nonsense"), "only entry is refused");
  expectEqual(storedSettings.blacklist, ["example.com", "blocked.test"], "a typo does not empty the list");
  await changeValue(blockField, "example.com\nblocked.test", "input");

  // A rule added in the popup must survive the next change made here
  await act(async () => {
    storedSettings = { ...storedSettings, blacklist: [...storedSettings.blacklist, "shop.test"] };
    storageListeners.forEach((listener) => listener({ [SETTINGS_KEY]: { newValue: storedSettings } }, "sync"));
  });
  expectEqual(blockField.value, "example.com\nblocked.test\nshop.test", "a rule from the popup is shown");

  await openSection("Appearance");
  expectEqual(getToggle("System").dataset.state, "checked", "default theme preference");
  await act(async () => { getToggle("Dark").click(); });
  await waitFor(() => expectEqual(storedTheme, "dark", "dark theme persistence"), "dark theme save");
  expectEqual(document.documentElement.dataset.theme, "dark", "dark theme immediate application");
  await act(async () => {
    const darkToggle = getToggle("Dark");
    darkToggle.focus();
    darkToggle.dispatchEvent(new browserWindow.KeyboardEvent("keydown", { key: "ArrowLeft", code: "ArrowLeft", bubbles: true }) as unknown as KeyboardEvent);
  });
  // Radix moves roving focus in a timeout, after the keydown handler returns.
  await waitFor(
    () => expect(document.activeElement === getToggle("Light"), "Theme Toggle Group supports arrow-key roving focus"),
    "theme arrow-key focus"
  );
  await act(async () => { getToggle("Light").click(); });
  await waitFor(() => expectEqual(storedTheme, "light", "theme keyboard persistence"), "theme keyboard navigation");
  expectEqual(document.documentElement.dataset.theme, "light", "light theme immediate application");
  await act(async () => { getToggle("System").click(); });
  await waitFor(() => expectEqual(storedTheme, "system", "system theme persistence"), "system theme save");
  expectEqual(document.documentElement.dataset.theme, "light", "system theme resolution");
  expect(themeWriteCount >= 3, "Theme changes should persist through Chrome sync storage");

  const previewStyle = (): string | undefined =>
    document.querySelector<HTMLElement>('#appearance [data-euc-badge-host="true"]')?.dataset.ehiniumBadgeStyle;
  expectEqual(previewStyle(), "default", "the preview starts with the saved badge style");
  expect(document.querySelector('#appearance [inert] [data-euc-badge-value="2.27 kg"]'), "the preview has a sample that is only to look at");
  expect(getElement("#badge-style-description").textContent?.includes("Compact is smaller"), "the styles are explained in words too");
  expect(document.querySelector('[role="radiogroup"][aria-describedby="badge-style-description"]'), "and the control points to that text");
  await act(async () => { getToggle("Compact").click(); });
  expectEqual(previewStyle(), "compact", "the preview follows the choice");
  expectEqual(document.querySelectorAll('#appearance [data-euc-badge-host="true"]').length, 1, "one badge in the preview");
  await waitFor(() => expectEqual(storedSettings.badgeStyle, "compact", "badge style persistence"), "badge style save");
  expectEqual(storedSettings.blacklist.at(-1), "shop.test", "a later change keeps the rule added in the popup");
  await chooseSelect("badge-visibility", "Show on hover");
  await waitFor(() => expectEqual(storedSettings.badgeVisibility, "hover", "badge visibility persistence"), "badge visibility save");

  failNextSettingsWrite = true;
  await act(async () => { getToggle("Minimal").click(); });
  await waitFor(
    () => expectEqual(document.querySelector('header [role="alert"]')?.textContent, "Your last change wasn't saved. Try again.", "failed save message"),
    "save error status"
  );
  await waitFor(
    () => {
      expectEqual(getToggle("Compact").getAttribute("aria-checked"), "true", "the control returns to the stored value");
      expectEqual(previewStyle(), "compact", "and so does the preview");
    },
    "failed save rollback"
  );

  await openSection("About");
  const aboutSection = getElement<HTMLElement>("#about");
  for (const text of ["0.2.1", "Frankfurter and Fawaz", "Ehsan Rabipour"]) {
    expect(aboutSection.textContent?.includes(text), `About shows ${text}`);
  }
  for (const [label, href] of [
    ["Email", "mailto:hello@ehsanrp.com"],
    ["Telegram", "https://t.me/ehinium"],
    ["X", "https://x.com/ehinium"],
    ["Instagram", "https://instagram.com/ehinium"],
    ["Source code", "https://github.com/ehinium/ehinium-universal-converter"],
    ["Privacy policy", "https://ehinium.github.io/ehinium-universal-converter/privacy.html"],
  ] as const) {
    const link = Array.from(aboutSection.querySelectorAll("a")).find((candidate) => candidate.textContent?.startsWith(label));
    expectEqual(link?.getAttribute("href"), href, `${label} link destination`);
    if (href.startsWith("https:")) {
      expectEqual(link?.getAttribute("target"), "_blank", `${label} opens a new tab`);
      expect(link?.rel.includes("noopener") && link.textContent?.includes("opens in a new tab"), `${label} says it opens a new tab`);
    }
  }
  // The tab that opens after installing
  await act(async () => { root?.unmount(); });
  storedSettings = { ...initialSettings, targetCurrency: "USD", unitSystem: "metric" };
  browserWindow.happyDOM.setURL("chrome-extension://ehinium/settings.html?setup");
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(themeModule.ThemeProvider, null, createElement(appModule.default)));
  });
  await waitFor(() => expectEqual(document.querySelector("section h2")?.textContent, "Does this look right?", "first question"), "setup load");
  expect(!document.querySelector("nav") && !document.querySelector("#general"), "nothing else is asked");
  expectEqual(getElement("#target-currency").getAttribute("aria-label"), "Convert prices to: USD - United States Dollar", "US dollars are preselected");
  expectEqual(getToggle("Metric").dataset.state, "checked", "the metric system is preselected");
  await act(async () => { getToggle("Imperial").click(); });
  await waitFor(() => expectEqual(storedSettings.unitSystem, "imperial", "setup units persistence"), "setup units save");
  await act(async () => { getButton("Looks right").click(); });
  expect(document.activeElement?.textContent === "You're all set", "the confirmation is announced");
  expect(!window.location.search.includes("setup"), "reloading does not ask again");
  expectEqual(storedSettings.unitSystem, "imperial", "confirming keeps the choice");
  await act(async () => { getButton("See all settings").click(); });
  expect(document.querySelector("nav") && document.querySelector("#general"), "all settings are one click away");
  expectEqual(document.activeElement?.id, "general", "focus moves to the settings");
  expectEqual(window.location.search, "", "the popup finds this tab as the settings page");

  expect(settingsWriteCount >= 11, "Options interactions should persist through the settings controller");
} finally {
  if (root) {
    await act(async () => { root?.unmount(); });
  }
  await vite.close();
  browserWindow.close();
}
