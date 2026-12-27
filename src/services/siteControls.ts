import type { ExtensionMessage } from "../shared/messages";
import type { UserSettings } from "../types/settings";
import { isDomainAllowed, matchesDomain } from "./domainRules";

function normalizeDomain(domain: string): string {
  return domain.trim().toLowerCase().replace(/^\.+|\.+$/gu, "");
}

// Mirrors exclude_matches in public/manifest.json: Chrome never runs content scripts there.
function isExtensionStore({ hostname, pathname }: URL): boolean {
  return (
    hostname === "chromewebstore.google.com" ||
    (hostname === "chrome.google.com" && pathname.startsWith("/webstore"))
  );
}

export function getSupportedHostname(url: string | undefined): string | null {
  if (!url) {
    return null;
  }

  try {
    const parsed = new URL(url);

    if (
      (parsed.protocol !== "http:" && parsed.protocol !== "https:") ||
      !parsed.hostname ||
      isExtensionStore(parsed)
    ) {
      return null;
    }

    return normalizeDomain(parsed.hostname);
  } catch {
    return null;
  }
}

export async function getActiveTabHostname(): Promise<string | null> {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });

    return getSupportedHostname(tab?.url);
  } catch {
    return null;
  }
}

/** A tab opened before the extension was installed or updated has no content script to answer. */
export async function activeTabNeedsReload(): Promise<boolean> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id === undefined || tab.status === "loading") return false;

  try {
    await chrome.tabs.sendMessage(tab.id, { type: "PING" } satisfies ExtensionMessage);
    return false;
  } catch {
    return true;
  }
}

export async function reloadActiveTab(): Promise<void> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id !== undefined) await chrome.tabs.reload(tab.id);
}

export function setSiteAllowed(
  settings: UserSettings,
  hostname: string,
  allowed: boolean
): UserSettings {
  const normalizedHostname = normalizeDomain(hostname);

  if (!normalizedHostname) {
    return settings;
  }

  if (!allowed) {
    const whitelist = settings.whitelist.filter(
      (domain) => normalizeDomain(domain) !== normalizedHostname
    );
    // Leaving the list of allowed sites is enough, unless an empty list would then allow every site.
    if (whitelist.length > 0 && !isDomainAllowed(normalizedHostname, { ...settings, whitelist })) {
      return { ...settings, whitelist };
    }

    const blacklist = settings.blacklist.some(
      (domain) => normalizeDomain(domain) === normalizedHostname
    )
      ? settings.blacklist
      : [...settings.blacklist, normalizedHostname];

    return { ...settings, blacklist };
  }

  const blacklist = settings.blacklist.filter(
    (domain) => !matchesDomain(normalizedHostname, domain)
  );
  const withoutBlockingEntries = { ...settings, blacklist };

  if (
    withoutBlockingEntries.whitelist.length > 0 &&
    !isDomainAllowed(normalizedHostname, withoutBlockingEntries)
  ) {
    return {
      ...withoutBlockingEntries,
      whitelist: [...withoutBlockingEntries.whitelist, normalizedHostname],
    };
  }

  return withoutBlockingEntries;
}

/** `null` goes back to detecting the currency, so a rule for a parent domain has to go too. */
export function setSiteCurrency(
  settings: UserSettings,
  hostname: string,
  currency: string | null
): UserSettings {
  // "www.shop.com" and "shop.com" are one site to the user.
  const site = normalizeDomain(hostname).replace(/^www\./u, "");
  const siteCurrencies = Object.fromEntries(
    Object.entries(settings.siteCurrencies).filter(([domain]) => currency !== null || !matchesDomain(hostname, domain))
  );

  return {
    ...settings,
    siteCurrencies: currency === null ? siteCurrencies : { ...siteCurrencies, [site]: currency },
  };
}
