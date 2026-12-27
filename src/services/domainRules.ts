import type { UserSettings as Settings } from "../types/settings";

function normalizeHostname(hostname: string): string {
  return hostname.trim().toLowerCase().replace(/\.+$/, "");
}

/** True when `domain` is the hostname or one of its parent domains. */
export function matchesDomain(hostname: string, domain: string): boolean {
  const normalizedHostname = normalizeHostname(hostname);
  const normalizedDomain = normalizeHostname(domain).replace(/^\.+/, "");

  return (
    normalizedDomain.length > 0 &&
    (normalizedHostname === normalizedDomain ||
      normalizedHostname.endsWith(`.${normalizedDomain}`))
  );
}

/** The currency the user set for this site. A rule for the site itself wins over one for its parent domain. */
export function getSiteCurrency(
  hostname: string,
  siteCurrencies: Settings["siteCurrencies"]
): string | undefined {
  const [domain] = Object.keys(siteCurrencies)
    .filter((site) => matchesDomain(hostname, site))
    .sort((left, right) => right.length - left.length);

  return siteCurrencies[domain];
}

export function isDomainAllowed(
  hostname: string,
  settings: Settings
): boolean {
  if (settings.blacklist.some((domain) => matchesDomain(hostname, domain))) {
    return false;
  }

  if (settings.whitelist.length === 0) {
    return true;
  }

  return settings.whitelist.some((domain) => matchesDomain(hostname, domain));
}
