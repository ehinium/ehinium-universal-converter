import type { UserSettings } from "../types/settings";
import { getSiteCurrency, isDomainAllowed } from "./domainRules";
import { activeTabNeedsReload,
  getSupportedHostname,
  setSiteAllowed,
  setSiteCurrency,
 } from "./siteControls";

const settings: UserSettings = {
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

function expectEqual<T>(actual: T, expected: T, description: string): void {
  if (actual !== expected) {
    throw new Error(
      `${description}: expected ${String(expected)}, received ${String(actual)}`
    );
  }
}

const blocked = setSiteAllowed(settings, "www.amazon.com", false);
expectEqual(
  isDomainAllowed("www.amazon.com", blocked),
  false,
  "blocking current hostname prevents rendering"
);

const unblocked = setSiteAllowed(blocked, "www.amazon.com", true);
expectEqual(
  isDomainAllowed("www.amazon.com", unblocked),
  true,
  "unblocking current hostname allows rendering"
);

const parentBlocked = {
  ...settings,
  blacklist: ["amazon.com"],
};
expectEqual(
  isDomainAllowed(
    "www.amazon.com",
    setSiteAllowed(parentBlocked, "www.amazon.com", true)
  ),
  true,
  "enabling removes parent-domain blacklist entries"
);

for (const url of [
  undefined,
  "",
  "chrome://settings",
  "chrome-extension://abc/popup.html",
  "file:///tmp/example.html",
  "not a url",
]) {
  expectEqual(getSupportedHostname(url), null, `unsupported URL ${String(url)}`);
}

expectEqual(
  getSupportedHostname("https://WWW.Example.COM/path"),
  "www.example.com",
  "supported URL hostname"
);

const allowList = { ...settings, whitelist: ["amazon.com", "shop.example.com"] };
const leftAllowList = setSiteAllowed(allowList, "shop.example.com", false);
expectEqual(leftAllowList.whitelist.join(), "amazon.com", "turning a site off removes it from the allowed list");
expectEqual(leftAllowList.blacklist.length, 0, "the site is not stored in both lists");
expectEqual(
  isDomainAllowed("other.example", setSiteAllowed({ ...settings, whitelist: ["shop.example.com"] }, "shop.example.com", false)),
  false,
  "turning off the only allowed site must not turn every other site on"
);

for (const url of ["https://chromewebstore.google.com/detail/x", "https://chrome.google.com/webstore/category"]) {
  expectEqual(getSupportedHostname(url), null, `extension store ${url}`);
}
expectEqual(getSupportedHostname("https://chrome.google.com/other"), "chrome.google.com", "only the store path is excluded");

const tab = { id: 4, status: "complete" };
let answers = true;
Object.defineProperty(globalThis, "chrome", {
  configurable: true,
  value: {
    tabs: {
      query: async () => [tab],
      sendMessage: async () => {
        if (!answers) throw new Error("Receiving end does not exist.");
      },
    },
  },
});
expectEqual(await activeTabNeedsReload(), false, "a page with the content script works already");
answers = false;
expectEqual(await activeTabNeedsReload(), true, "a page opened before installation needs a reload");
tab.status = "loading";
expectEqual(await activeTabNeedsReload(), false, "a page that is still loading gets the script by itself");

const canadian = setSiteCurrency(settings, "www.shop.example.com", "CAD");
expectEqual(JSON.stringify(canadian.siteCurrencies), '{"shop.example.com":"CAD"}', "the site is stored without www");
for (const [hostname, expected] of [
  ["shop.example.com", "CAD"],
  ["www.shop.example.com", "CAD"],
  ["example.com", undefined],
  ["othershop.example.com", undefined],
] as const) {
  expectEqual(getSiteCurrency(hostname, canadian.siteCurrencies), expected, `currency of ${hostname}`);
}
const australian = setSiteCurrency(canadian, "au.shop.example.com", "AUD");
expectEqual(getSiteCurrency("au.shop.example.com", australian.siteCurrencies), "AUD", "the closest rule wins");
expectEqual(getSiteCurrency("shop.example.com", australian.siteCurrencies), "CAD", "a subdomain has its own currency");
expectEqual(
  JSON.stringify(setSiteCurrency(australian, "au.shop.example.com", null).siteCurrencies),
  "{}",
  "back to automatic leaves no rule that still applies"
);
