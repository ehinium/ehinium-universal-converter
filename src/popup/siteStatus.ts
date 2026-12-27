import { t, type MessageKey } from "../i18n";
import { isDomainAllowed, matchesDomain } from "../services/domainRules";
import type { UserSettings } from "../types/settings";

const convertedContent: Record<UserSettings["converterMode"], MessageKey> = {
  everything: "convertingEverything",
  currencies: "convertingCurrencies",
  units: "convertingUnits",
};

/** Says what the saved settings do on this site, and which rule is responsible when it is off. */
export function describeSite(settings: UserSettings, hostname: string): string {
  if (isDomainAllowed(hostname, settings)) {
    const status = t(convertedContent[settings.converterMode]);
    return settings.badgeVisibility === "hover" ? t("shownOnHover", status) : status;
  }

  const rules = settings.blacklist.filter((domain) => matchesDomain(hostname, domain));
  if (rules.length === 0) return t("offNotAllowed");

  const widerRule = rules.find((domain) => !matchesDomain(domain, hostname));
  return widerRule ? t("offByRule", widerRule) : t("offHere");
}
